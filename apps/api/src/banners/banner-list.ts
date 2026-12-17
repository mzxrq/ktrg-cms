import { publicCache } from "../lib/public-cache";
import { Elysia, t, type Static } from "elysia";
import { createMemoryListStore } from "../admin-lists/list-memory-store";
import { rowOut, type ListDef } from "../admin-lists/list-routes";
import { createListService } from "../admin-lists/list-service";
import { bad, ok, type ListRow, type ListRules, type ListStore } from "../admin-lists/list-types";
import type { AuditWriter } from "../audit/audit-log";
import { fail } from "../auth/http";
import { routeKit, type KitServices, type RouteOptions } from "../auth/route-kit";
import { cleanTranslations } from "../db/translations";
import { isPhotoUrl } from "../lib/https-url";
import { translationsSchema } from "../lib/schemas";

/**
 * A photo in the carousel at the top of the home page: an https link (uploaded with POST /admin/uploads, or pasted),
 * a short description read out by screen readers (Japanese required), its place in the order, and whether it shows.
 */
export const BANNER_FIELDS = {
  imageUrl: t.String({ minLength: 1, maxLength: 500 }),
  /** Who took the photo / where it is from, shown on it (may hold links). */
  imageCredit: t.Optional(t.Union([t.String({ maxLength: 500 }), t.Null()])),
  altJa: t.String({ minLength: 1, maxLength: 200 }),
  altEn: t.Union([t.String({ maxLength: 200 }), t.Null()]),
  /** The other content languages (admin entry; visitors see ja / en). */
  translations: t.Optional(translationsSchema({ alt: 200 })),
  published: t.Boolean(),
};

const bannerFields = t.Object(BANNER_FIELDS);
export type BannerFields = Static<typeof bannerFields>;
/** `sortOrder` is not a field of the form: a new banner goes last, and the arrows on the banner page move it. */
export type BannerRow = ListRow & BannerFields & { sortOrder: number };

export interface BannerStore extends ListStore<BannerRow, BannerFields> {
  /** Published banners in their order (then oldest first). */
  listPublic(): Promise<BannerRow[]>;
  /** Every banner, in the same order. */
  listOrdered(): Promise<BannerRow[]>;
  /** Puts them in this order. False unless `ids` is every banner, once each. */
  reorder(actor: string, ids: string[]): Promise<boolean>;
}

export const BANNER_AUDIT = { create: "banner.create", update: "banner.update", delete: "banner.delete" } as const;

/**
 * The photo is an https link (on one of `photoHosts`, PHOTO_HOSTS, when that is set); the Japanese description is not
 * just spaces; a blank English one is cleared.
 */
export const bannerRules = (photoHosts: readonly string[] = []): ListRules<BannerFields> => async (fields) => {
  const out = { ...fields };
  if (out.imageUrl !== undefined) {
    out.imageUrl = out.imageUrl.trim();
    if (!isPhotoUrl(out.imageUrl, photoHosts)) return bad("invalid_photo_url");
  }
  if (out.altJa !== undefined) {
    out.altJa = out.altJa.trim();
    if (out.altJa === "") return bad("validation_failed");
  }
  if (out.altEn !== undefined) out.altEn = out.altEn?.trim() || null;
  if (out.imageCredit !== undefined) out.imageCredit = out.imageCredit?.trim() || null;
  if (out.translations !== undefined) out.translations = cleanTranslations(out.translations);
  return ok(out);
};

export type BannerService = ReturnType<typeof createBannerService>;

export function createBannerService(deps: { store: BannerStore; photoHosts?: readonly string[] }) {
  return {
    ...createListService({ store: deps.store, rules: bannerRules(deps.photoHosts) }),
    publicBanners: () => deps.store.listPublic(),
    ordered: () => deps.store.listOrdered(),
    reorder: (actor: string, ids: string[]) => deps.store.reorder(actor, ids),
  };
}

/** In-memory banners for tests and the dev page. */
export function createMemoryBannerStore(audit: AuditWriter, opts: { now?: () => Date } = {}) {
  const list = createMemoryListStore<BannerFields & { sortOrder: number }>(audit, BANNER_AUDIT, opts);
  const ordered = () => [...list.rows.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.getTime() - b.createdAt.getTime());
  const store: BannerStore = {
    ...list.store,
    create: (actor, fields) => list.store.create(actor, { ...fields, sortOrder: Math.max(0, ...[...list.rows.values()].map((b) => b.sortOrder)) + 1 }),
    async listPublic() {
      return ordered().filter((b) => b.published);
    },
    async listOrdered() {
      return ordered();
    },
    async reorder(actor, ids) {
      if (ids.length !== list.rows.size || new Set(ids).size !== ids.length || !ids.every((id) => list.rows.has(id))) return false;
      ids.forEach((id, i) => (list.rows.get(id)!.sortOrder = i + 1));
      await audit.record({ actorUserId: actor, action: "banner.reorder", targetId: null });
      return true;
    },
  };
  return { store, rows: list.rows };
}

export interface BannerServices extends KitServices {
  banners: BannerService;
}

/** The home page banners as an admin list (`banner.manage`). */
export const bannerList: ListDef<"banners", typeof BANNER_FIELDS, BannerRow, BannerServices> = {
  key: "banners",
  permission: "banner.manage",
  fields: BANNER_FIELDS,
  service: (s) => s.banners,
  ops: { create: true, edit: true, delete: true },
  ui: {
    history: true,
    title: { ja: "バナー", en: "Banners", th: "แบนเนอร์" },
    intro: {
      ja: "トップページ上部にスライド表示されるバナー画像です。利用許諾のある横長画像（推奨：1600×1000px程度）のみ登録してください。上から順に表示され、矢印ボタンで順序を変更できます。",
      en: "Hero slideshow photos displayed at the top of the home page. Upload only licensed landscape photos (approx. 1600 × 1000 px). Shown in top-to-bottom order; use the arrows to reorder.",
      th: "รูปภาพสไลด์ด้านบนของหน้าแรก กรุณาใช้เฉพาะภาพแนวนอนที่ได้รับอนุญาตแล้ว (ขนาดประมาณ 1600 × 1000 พิกเซล) แสดงเรียงจากบนลงล่าง และใช้ปุ่มลูกศรเปลี่ยนลำดับได้",
    },
    newLabel: { ja: "新しいバナー", en: "New banner", th: "แบนเนอร์ใหม่" },
    deleteWarning: { ja: "このバナーを削除します。よろしいですか？（アップロード済みの画像ファイルは残ります）", en: "Delete this banner? (The uploaded photo file will remain in the library.)", th: "ต้องการลบแบนเนอร์นี้หรือไม่? (ไฟล์รูปภาพที่อัปโหลดไว้จะยังคงอยู่)" },
    titleField: "alt",
    fields: [
      {
        name: "imageUrl",
        kind: "image",
        label: { ja: "写真", en: "Photo", th: "รูปภาพ" },
        hint: { ja: "画像をアップロードするか、https:// で始まるURLを入力してください。", en: "Upload an image or paste a URL starting with https://.", th: "อัปโหลดรูปภาพ หรือวาง URL ที่ขึ้นต้นด้วย https://" },
        required: true,
      },
      {
        name: "imageCredit",
        kind: "text",
        label: { ja: "写真の出典・クレジット", en: "Photo credit", th: "ที่มาและเครดิตรูปภาพ" },
        hint: {
          ja: "写真上に ℹ︎ アイコン付きで表示されます。リンクは [表示テキスト](https://…) の形式で記述できます。例：撮影：山田 太郎 / [Wikimedia Commons](https://commons.wikimedia.org/)",
          en: "Displayed on the photo with an ℹ︎ icon. Format links as [label](https://…). Example: Photo: Taro Yamada / [Wikimedia Commons](https://commons.wikimedia.org/)",
          th: "แสดงบนรูปภาพพร้อมไอคอน ℹ︎ ใส่ลิงก์ในรูปแบบ [ข้อความ](https://…) เช่น Photo: Taro Yamada / [Wikimedia Commons](https://commons.wikimedia.org/)",
        },
      },
      {
        name: "alt",
        kind: "bilingual",
        label: { ja: "代替テキスト（写真の説明）", en: "Alt text (photo description)", th: "ข้อความอธิบายรูปภาพ (Alt text)" },
        hint: { ja: "スクリーンリーダーで読み上げられる説明文です。例：金剛山の山頂から見た朝日", en: "Read aloud by screen readers. Example: Sunrise from the summit of Mt. Kongō", th: "คำอธิบายสำหรับโปรแกรมอ่านหน้าจอ เช่น พระอาทิตย์ขึ้นจากยอดเขาคองโก" },
        required: true,
      },
      {
        name: "published",
        kind: "boolean",
        label: { ja: "公開する（トップページに表示）", en: "Publish (show on the home page)", th: "เผยแพร่ (แสดงในหน้าแรก)" },
        inList: { yes: { ja: "公開中", en: "Published", th: "เผยแพร่แล้ว" }, no: { ja: "下書き", en: "Draft", th: "ฉบับร่าง" } },
      },
    ],
  },
};

/** The banner page: every banner in the order visitors see them, and the arrows that change it. */
export function bannerOrderRoutes(getServices: () => BannerServices, opts: RouteOptions) {
  const { plugins } = routeKit(getServices, opts);
  return new Elysia({ prefix: "/admin", detail: { tags: ["Admin content"] } })
    .use(plugins)
    .get("/banners/order", async () => ({ ok: true as const, items: (await getServices().banners.ordered()).map(rowOut) }), { auth: "banner.manage" })
    .put(
      "/banners/order",
      async ({ user, body, set }) => ((await getServices().banners.reorder(user.id, body.ids)) ? { ok: true as const } : fail(set, 422, "validation_failed")),
      { auth: "banner.manage", rateLimit: { adminWriteUser: "user.id" }, body: t.Object({ ids: t.Array(t.String({ format: "uuid" }), { maxItems: 1000 }) }) },
    );
}

/** What visitors get: published banners in order, without the admin's fields. */
export function publicBannerRoutes(getBanners: () => BannerService) {
  return new Elysia({ detail: { tags: ["Content"] } }).get("/banners", async ({ set }) => {
    publicCache(set);
    return {
      ok: true as const,
      banners: (await getBanners().publicBanners()).map(({ id, imageUrl, imageCredit, altJa, altEn }) => ({ id, imageUrl, imageCredit, altJa, altEn })),
    };
  });
}
