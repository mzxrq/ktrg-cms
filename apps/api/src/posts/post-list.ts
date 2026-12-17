import { publicCache } from "../lib/public-cache";
import { Elysia, t, type Static } from "elysia";
import { createMemoryListStore } from "../admin-lists/list-memory-store";
import type { ListDef } from "../admin-lists/list-routes";
import { createListService } from "../admin-lists/list-service";
import { bad, ok, type ListRow, type ListRules, type ListStore } from "../admin-lists/list-types";
import type { AuditWriter } from "../audit/audit-log";
import { fail } from "../auth/http";
import type { KitServices } from "../auth/route-kit";
import { cleanTranslations } from "../db/translations";
import { isPhotoUrl } from "../lib/https-url";
import { translationsSchema, uuidParams } from "../lib/schemas";
import { siteToday } from "../lib/site";

const nullable = (max: number) => t.Union([t.String({ maxLength: max }), t.Null()]);

/** The most posts one public answer carries. A blog of tens of posts never reaches it; a runaway one cannot grow the answer without end. */
export const PUBLIC_POSTS_LIMIT = 50;

/**
 * A blog post as the admin writes it: a title and body, an optional photo at the top, who wrote it, and the day it
 * is dated. Japanese is required and English falls back to it. A draft until published, and hidden until its day
 * arrives, so a post can be written early. The body may hold the rich-text markers (links, footnotes, headings,
 * lists, photos) that the web app renders.
 */
export const POST_FIELDS = {
  titleJa: t.String({ minLength: 1, maxLength: 200 }),
  titleEn: nullable(200),
  bodyJa: t.String({ minLength: 1, maxLength: 20000 }),
  bodyEn: nullable(20000),
  authorNameJa: nullable(100),
  authorNameEn: nullable(100),
  coverPhotoUrl: nullable(500),
  coverCredit: nullable(500),
  authorPhotoUrl: nullable(500),
  /** The place of the directory this post is about, or none. */
  placeId: t.Union([t.String({ format: "uuid" }), t.Null()]),
  /** A route and a waypoint (a sutra mound is one) this post is about, or none. */
  routeId: t.Union([t.String({ format: "uuid" }), t.Null()]),
  spotId: t.Union([t.String({ format: "uuid" }), t.Null()]),
  /** The writer picked for the post (see author-list.ts), or none: the byline is then the account that made it. */
  authorId: t.Union([t.String({ format: "uuid" }), t.Null()]),
  /** What search engines and shared links show (2026-12-07, user); empty = the title and the start of the text. */
  seoTitleJa: t.Optional(nullable(120)),
  seoTitleEn: t.Optional(nullable(120)),
  seoDescriptionJa: t.Optional(nullable(300)),
  seoDescriptionEn: t.Optional(nullable(300)),
  /** The picture a shared link shows; empty = the photo at the top. */
  shareImageUrl: t.Optional(nullable(500)),
  /** YYYY-MM-DD, Japan time: from this day visitors no longer see it; empty = no end. */
  unpublishOn: t.Optional(t.Union([t.String({ format: "date" }), t.Null()])),
  /** The other content languages (admin entry; visitors see ja / en). */
  translations: t.Optional(translationsSchema({ title: 200, body: 20000, authorName: 100, seoTitle: 120, seoDescription: 300 })),
  /** YYYY-MM-DD, Japan time: the day the post is dated and from which visitors see it. */
  publishedOn: t.String({ format: "date" }),
  /** A blog post, or a page at /p/<slug> (not in the blog, no comments). Left out = a post. */
  kind: t.Optional(t.Union([t.Literal("post"), t.Literal("page")])),
  /** A page's address; ignored for a post. */
  slug: t.Optional(nullable(60)),
  /** The post's tags (see tag-list.ts), at most ten. */
  tagIds: t.Optional(t.Array(t.String({ format: "uuid" }), { maxItems: 10 })),
  published: t.Boolean(),
};

const postFields = t.Object(POST_FIELDS);
export type PostFields = Static<typeof postFields>;
/** The account behind a post is read with it (never saved from the form): its name and photo are the byline when the post names no one. */
export type PostRow = ListRow & PostFields & { authorUserId?: string | null; accountName?: string | null; accountPhotoUrl?: string | null; tags?: { id: string; nameJa: string; nameEn: string | null }[]; writer?: { nameJa: string; nameEn: string | null; photoUrl: string | null } | null };

export interface PostStore extends ListStore<PostRow, PostFields> {
  /** Published posts dated `today` (YYYY-MM-DD) or earlier, newest first, at most PUBLIC_POSTS_LIMIT; only one tag's with `tagId`. */
  /** Published posts, newest first: `limit` of them (default one page), after skipping `offset`. */
  listPublic(today: string, tagId?: string, offset?: number, limit?: number): Promise<PostRow[]>;
  /** One post, only if a visitor may read it on `today`. */
  getPublic(id: string, today: string): Promise<PostRow | null>;
  /** The page an old address now leads to (its address today), or null. */
  redirectFor(oldSlug: string): Promise<string | null>;
  /** The page or post holding an address, whatever its state (an address is used once). */
  findBySlug(slug: string): Promise<PostRow | null>;
  /** Published pages dated `today` or earlier, oldest first; and one of them by its address. */
  listPublicPages(today: string): Promise<PostRow[]>;
  getPublicPage(slug: string, today: string): Promise<PostRow | null>;
}

/** A page's address: lower-case letters, digits and single hyphens ("access-guide"). */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const POST_AUDIT = { create: "post.create", update: "post.update", delete: "post.delete" } as const;

const REQUIRED = ["titleJa", "bodyJa"] as const;
const OPTIONAL = ["titleEn", "bodyEn", "authorNameJa", "authorNameEn", "coverCredit", "seoTitleJa", "seoTitleEn", "seoDescriptionJa", "seoDescriptionEn"] as const;
const PHOTOS = ["coverPhotoUrl", "authorPhotoUrl", "shareImageUrl"] as const;

/**
 * The Japanese title and body are required (not just spaces), blank English and blank optional text are cleared,
 * and each photo is an https link (on one of `photoHosts`, PHOTO_HOSTS, when that is set).
 */
export const postRules = (photoHosts: readonly string[] = [], store?: Pick<PostStore, "findBySlug">): ListRules<PostFields> => async (fields) => {
  const out = { ...fields };
  if (out.kind === undefined && !("id" in fields)) out.kind = "post";
  if (out.kind === "page") {
    // A page needs its own address. On an edit the rules see the whole row (with its id), so a page never clashes with itself.
    const slug = out.slug?.trim().toLowerCase() ?? "";
    if (!SLUG.test(slug)) return bad("validation_failed");
    const taken = store ? await store.findBySlug(slug) : null;
    if (taken && taken.id !== (fields as { id?: string }).id) return bad("conflict");
    out.slug = slug;
  } else if (out.slug !== undefined) {
    // shortcut: a post's address is only cleared when it is sent; one left from a page that became a post is unused but still taken.
    out.slug = null;
  }
  for (const k of REQUIRED) {
    if (out[k] === undefined) continue;
    out[k] = out[k].trim();
    if (out[k] === "") return bad("validation_failed");
  }
  for (const k of OPTIONAL) if (out[k] !== undefined) out[k] = out[k]?.trim() || null;
  for (const k of PHOTOS) {
    if (out[k] === undefined) continue;
    out[k] = out[k]?.trim() || null;
    if (out[k] !== null && !isPhotoUrl(out[k]!, photoHosts)) return bad("invalid_photo_url");
  }
  if (out.translations !== undefined) out.translations = cleanTranslations(out.translations);
  if (out.tagIds !== undefined) out.tagIds = [...new Set(out.tagIds)];
  // It must end after it starts (an edit sends only what changes, so the check runs when both are known).
  if (out.unpublishOn && out.publishedOn && out.unpublishOn <= out.publishedOn) return bad("validation_failed");
  return ok(out);
};

export type PostService = ReturnType<typeof createPostService>;

/** The admin list of blog posts, and what visitors read. */
export function createPostService(deps: { store: PostStore; photoHosts?: readonly string[]; now?: () => Date; placeExists?: (id: string) => Promise<boolean>; routeExists?: (id: string) => Promise<boolean>; spotExists?: (id: string) => Promise<boolean>; authorExists?: (id: string) => Promise<boolean>; tagExists?: (id: string) => Promise<boolean> }) {
  const now = deps.now ?? (() => new Date());
  /** One page of the blog, and where the next one starts (null on the last): the list can go on past PUBLIC_POSTS_LIMIT. */
  async function publicPostsPage(tagId?: string, offset = 0): Promise<{ posts: PostRow[]; next: number | null }> {
    const rows = await deps.store.listPublic(siteToday(now()), tagId, offset, PUBLIC_POSTS_LIMIT + 1); // one more, to know if there is a next page
    return { posts: rows.slice(0, PUBLIC_POSTS_LIMIT), next: rows.length > PUBLIC_POSTS_LIMIT ? offset + PUBLIC_POSTS_LIMIT : null };
  }
  return {
    ...createListService({ store: deps.store, rules: postRules(deps.photoHosts, deps.store), relations: {
        ...(deps.placeExists ? { placeId: deps.placeExists } : {}),
        ...(deps.routeExists ? { routeId: deps.routeExists } : {}),
        ...(deps.spotExists ? { spotId: deps.spotExists } : {}),
        ...(deps.authorExists ? { authorId: deps.authorExists } : {}),
        ...(deps.tagExists ? { tagIds: deps.tagExists } : {}),
      },
    }),
    publicPosts: async (tagId?: string) => (await publicPostsPage(tagId)).posts,
    publicPostsPage,
    publicPost: (id: string) => deps.store.getPublic(id, siteToday(now())),
    publicPages: () => deps.store.listPublicPages(siteToday(now())),
    publicPage: (slug: string) => deps.store.getPublicPage(slug, siteToday(now())),
    /** Where a page that moved now is (its address today), or null. */
    pageRedirect: (slug: string) => deps.store.redirectFor(slug),
  };
}

/** In-memory posts for tests and the dev page; `tags` (a tag store's rows) names the tags on what visitors read. */
export function createMemoryPostStore(audit: AuditWriter, opts: { now?: () => Date; tags?: ReadonlyMap<string, { id: string; nameJa: string; nameEn: string | null }> } = {}) {
  const list = createMemoryListStore<PostFields>(audit, POST_AUDIT, opts);
  const readable = (p: PostRow, today: string) => p.published && p.publishedOn <= today && (!p.unpublishOn || p.unpublishOn > today);
  const withTags = (p: PostRow): PostRow => ({ ...p, tags: (p.tagIds ?? []).flatMap((id) => { const t = opts.tags?.get(id); return t ? [{ id: t.id, nameJa: t.nameJa, nameEn: t.nameEn }] : []; }) });
  const isPage = (p: PostRow) => p.kind === "page";
  const redirects = new Map<string, string>(); // old address -> post id
  const store: PostStore = {
    ...list.store,
    async create(actor, fields, id) {
      const made = await list.store.create(actor, fields, id);
      if (made.slug) redirects.delete(made.slug);
      return made;
    },
    async update(actor, id, expected, changes) {
      const old = list.rows.get(id)?.slug ?? null;
      const r = await list.store.update(actor, id, expected, changes);
      if (r && r !== "conflict") {
        if (r.slug) redirects.delete(r.slug);
        if (old && old !== r.slug) redirects.set(old, id);
      }
      return r;
    },
    async redirectFor(oldSlug) {
      const id = redirects.get(oldSlug);
      return (id && list.rows.get(id)?.slug) || null;
    },
    async listPublic(today, tagId, offset = 0, limit = PUBLIC_POSTS_LIMIT) {
      return [...list.rows.values()]
        .filter((p) => readable(p, today) && !isPage(p) && (!tagId || (p.tagIds ?? []).includes(tagId)))
        .sort((a, b) => b.publishedOn.localeCompare(a.publishedOn) || b.createdAt.getTime() - a.createdAt.getTime())
        .slice(offset, offset + limit)
        .map(withTags);
    },
    async getPublic(id, today) {
      const post = list.rows.get(id);
      return post && readable(post, today) && !isPage(post) ? withTags(post) : null;
    },
    async findBySlug(slug) {
      return [...list.rows.values()].find((p) => p.slug === slug) ?? null;
    },
    async listPublicPages(today) {
      return [...list.rows.values()].filter((p) => isPage(p) && readable(p, today)).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    },
    async getPublicPage(slug, today) {
      return [...list.rows.values()].find((p) => isPage(p) && p.slug === slug && readable(p, today)) ?? null;
    },
  };
  return { store, rows: list.rows };
}

export interface PostServices extends KitServices {
  posts: PostService;
}

/** The blog as an admin list (`post.manage`). Its screens are generated, so there is no web code per field. */
export const postList: ListDef<"posts", typeof POST_FIELDS, PostRow, PostServices> = {
  key: "posts",
  permission: "post.manage",
  fields: POST_FIELDS,
  service: (s) => s.posts,
  ops: { create: true, edit: true, delete: true },
  ui: {
    history: true,
    title: { ja: "記事とページ", en: "Posts & Pages", th: "บทความและหน้าเว็บ" },
    intro: {
      ja: "ブログ記事およびカスタム固定ページを管理します。記事はブログ一覧に、固定ページは「/p/スラッグ」に表示されます。「公開する」をオンにすると、設定した「公開日」以降に利用者へ表示されます。",
      en: "Blog posts and custom static pages. Posts appear on the blog, while pages appear at /p/<slug>. Items become visible to visitors once \"Publish\" is checked and the scheduled date arrives.",
      th: "จัดการบทความบล็อกและหน้าเว็บที่สร้างเอง บทความจะแสดงในบล็อก ส่วนหน้าเว็บจะแสดงที่ /p/<สลัก> เนื้อหาจะแสดงต่อผู้เข้าชมเมื่อเลือก “เผยแพร่” และถึงวันที่กำหนด",
    },
    newLabel: { ja: "新しい記事・ページ", en: "New post or page", th: "บทความหรือหน้าเว็บใหม่" },
    deleteWarning: { ja: "この記事を削除します。よろしいですか？（アップロード済みの画像ファイルは残ります）", en: "Delete this post? (Uploaded photo files will remain in the library.)", th: "ต้องการลบบทความนี้หรือไม่? (ไฟล์รูปภาพที่อัปโหลดไว้จะยังคงอยู่)" },
    titleField: "title",
    fields: [
      { name: "title", kind: "bilingual", label: { ja: "タイトル", en: "Title", th: "ชื่อเรื่อง" }, required: true },
      {
        name: "kind",
        kind: "select",
        label: { ja: "種類", en: "Type", th: "ประเภท" },
        options: [
          { value: "post", label: { ja: "ブログ記事", en: "Blog post", th: "บทความบล็อก" } },
          { value: "page", label: { ja: "ページ", en: "Page", th: "หน้าเว็บ" } },
        ],
        required: true,
        inList: {},
      },
      {
        name: "slug",
        kind: "text",
        label: { ja: "URLスラッグ（固定ページのみ）", en: "URL slug (pages only)", th: "สลัก URL (เฉพาะหน้าเว็บ)" },
        hint: { ja: "半角英小文字・数字・ハイフンのみ使用できます。例：access-guide（公開URLは /p/access-guide になります）。ブログ記事では使用しません。", en: "Lowercase letters, numbers, and hyphens only—e.g., access-guide (published at /p/access-guide). Not used for blog posts.", th: "ใช้ตัวพิมพ์เล็กภาษาอังกฤษ ตัวเลข และขีดกลางเท่านั้น เช่น access-guide (URL จะเป็น /p/access-guide) ไม่ใช้กับบทความบล็อก" },
        inList: { text: { ja: "/p/{value}", en: "/p/{value}", th: "/p/{value}" } },
      },
      {
        name: "body",
        kind: "bilingual-long",
        label: { ja: "本文", en: "Body", th: "เนื้อหา" },
        required: true,
      },
      {
        name: "publishedOn",
        kind: "date",
        side: true,
        label: { ja: "公開日", en: "Date", th: "วันที่เผยแพร่" },
        hint: { ja: "記事の表示日付です。この日付になるまで利用者には公開されません。", en: "Display date for the post. Visitors will not see it until this date arrives.", th: "วันที่ของบทความ ผู้เข้าชมจะยังไม่เห็นเนื้อหาจนกว่าจะถึงวันนี้" },
        required: true,
        inList: { text: { ja: "{value}", en: "{value}", th: "{value}" } },
      },
      {
        name: "published",
        kind: "boolean",
        side: true,
        label: { ja: "公開する（利用者に表示）", en: "Publish (visible to visitors)", th: "เผยแพร่ (แสดงต่อผู้เข้าชม)" },
        inList: { yes: { ja: "公開中", en: "Published", th: "เผยแพร่แล้ว" }, no: { ja: "下書き", en: "Draft", th: "ฉบับร่าง" } },
      },
      {
        name: "unpublishOn",
        kind: "date",
        side: true,
        label: { ja: "公開終了日", en: "Unpublish date", th: "วันที่สิ้นสุดการเผยแพร่" },
        hint: { ja: "この日以降は利用者に表示されなくなります。空欄の場合は無期限で公開されます。", en: "Hidden from visitors starting on this date. Leave blank to keep published indefinitely.", th: "ซ่อนจากผู้เข้าชมตั้งแต่วันนี้เป็นต้นไป เว้นว่างไว้หากต้องการเผยแพร่โดยไม่มีกำหนดสิ้นสุด" },
      },
      {
        name: "seoTitle",
        kind: "bilingual",
        side: true,
        label: { ja: "検索・共有用のタイトル", en: "SEO & share title", th: "ชื่อสำหรับผลการค้นหาและการแชร์" },
        hint: { ja: "検索結果やSNSシェア時に表示されるタイトルです。空欄の場合は記事のタイトルが使用されます。", en: "Title shown in search results and social previews. Leave blank to use the main title.", th: "ชื่อที่แสดงในผลการค้นหาและเมื่อแชร์บนโซเชียล หากเว้นว่างไว้จะใช้ชื่อเรื่องหลักแทน" },
      },
      {
        name: "seoDescription",
        kind: "bilingual",
        side: true,
        label: { ja: "検索・共有用の説明", en: "SEO & share description", th: "คำอธิบายสำหรับผลการค้นหาและการแชร์" },
        hint: { ja: "検索結果やSNSシェア時に表示される要約文です（120文字程度まで）。空欄の場合は本文の冒頭が使用されます。", en: "Short summary for search results and social previews (up to ~120 characters). Leave blank to use the opening text.", th: "คำอธิบายสั้นๆ สำหรับผลการค้นหาและการแชร์บนโซเชียล (ประมาณ 120 ตัวอักษร) หากเว้นว่างไว้จะใช้ข้อความต้นบทความแทน" },
      },
      {
        name: "shareImageUrl",
        kind: "image",
        side: true,
        label: { ja: "共有用の画像", en: "Social share image", th: "รูปภาพสำหรับการแชร์" },
        hint: { ja: "SNSシェア時に表示される画像です。空欄の場合はメイン画像が使用されます。", en: "Image shown when shared on social media. Leave blank to use the featured photo.", th: "รูปภาพที่แสดงเมื่อแชร์ลิงก์บนโซเชียล หากเว้นว่างไว้จะใช้รูปภาพหลักแทน" },
      },
      {
        name: "coverPhotoUrl",
        kind: "image",
        side: true,
        label: { ja: "メイン画像", en: "Featured photo", th: "รูปภาพหลัก" },
        hint: { ja: "画像をアップロードするか、https:// で始まるURLを入力してください（任意）。", en: "Upload an image or paste a URL starting with https:// (optional).", th: "อัปโหลดรูปภาพ หรือวาง URL ที่ขึ้นต้นด้วย https:// (ไม่บังคับ)" },
      },
      {
        name: "coverCredit",
        kind: "text",
        side: true,
        label: { ja: "写真の出典・クレジット", en: "Photo credit", th: "ที่มาและเครดิตรูปภาพ" },
        hint: {
          ja: "写真上に ℹ︎ アイコン付きで表示されます。リンクは [表示テキスト](https://…) の形式で記述できます。",
          en: "Displayed on the photo with an ℹ︎ icon. Format links as [label](https://…).",
          th: "แสดงบนรูปภาพพร้อมไอคอน ℹ︎ สามารถใส่ลิงก์ในรูปแบบ [ข้อความ](https://…)",
        },
      },
      {
        name: "authorId",
        kind: "relation",
        side: true,
        to: "authors",
        label: { ja: "投稿者", en: "Author", th: "ผู้เขียน" },
        hint: { ja: "通常は「自分」のままで、ログイン中アカウントのプロフィール（名前・写真）が使用されます。ゲスト寄稿者やキャラクター名義で公開する場合は一覧から選択してください（「投稿者を管理」から追加できます）。", en: "Normally left as yourself, using your logged-in profile name and photo. To publish under a guest contributor or mascot, select one from the list (manageable under \"Authors\").", th: "ปกติจะตั้งเป็นตัวเอง ซึ่งจะใช้ชื่อและรูปจากโปรไฟล์ที่เข้าสู่ระบบอยู่ หากต้องการโพสต์ในนามนักเขียนรับเชิญหรือมาสคอต ให้เลือกจากรายการ (เพิ่มได้ที่เมนู “ผู้เขียน”)" },
        noneLabel: { ja: "自分（ログイン中のアカウント）", en: "Myself (logged-in account)", th: "ตัวเอง (บัญชีที่เข้าสู่ระบบอยู่)" },
      },
      {
        name: "authorName",
        kind: "bilingual",
        side: true,
        label: { ja: "投稿者名を個別に入力（通常は空欄）", en: "Custom author name (usually blank)", th: "ระบุชื่อผู้เขียนเฉพาะกิจ (ปกติเว้นว่างไว้)" },
        hint: { ja: "この記事のみ別の投稿者名を表示したい場合に入力します（上の「投稿者」より優先されます。通常は空欄）。", en: "Use for a one-off author name on this post only; overrides \"Author\" above. Leave blank otherwise.", th: "กรอกเมื่อต้องการใช้ชื่อเฉพาะสำหรับบทความนี้เท่านั้น โดยจะใช้แทนช่อง “ผู้เขียน” ด้านบน (เว้นว่างได้)" },
      },
      { name: "authorPhotoUrl", kind: "image", side: true, label: { ja: "投稿者の写真", en: "Author's photo", th: "รูปผู้เขียน" }, hint: { ja: "空欄の場合はプロフィールの写真が使用されます。", en: "Leave blank to use the author's profile photo.", th: "หากเว้นว่างไว้จะใช้รูปโปรไฟล์แทน" } },
      { name: "tagIds", kind: "relations", side: true, to: "tags", label: { ja: "タグ", en: "Tags", th: "แท็ก" }, hint: { ja: "該当するタグを選択します（複数選択可）。新しいタグは「タグを管理」から作成できます。", en: "Select all tags that apply. Create or edit tags under \"Manage tags\".", th: "เลือกแท็กที่เกี่ยวข้อง (เลือกได้หลายรายการ) สามารถสร้างแท็กใหม่ได้ที่ “จัดการแท็ก”" } },
      { name: "routeId", kind: "route", side: true, label: { ja: "関連コース", en: "Related course", th: "เส้นทางที่เกี่ยวข้อง" }, noneLabel: { ja: "（なし）", en: "(none)", th: "(ไม่มี)" } },
      {
        name: "spotId",
        kind: "relation",
        side: true,
        to: "places",
        label: { ja: "関連スポット（経由地・経塚）", en: "Related waypoint or sutra mound", th: "จุดแวะหรือเนินฝังพระสูตรที่เกี่ยวข้อง" },
        hint: { ja: "経由地一覧から選択します（経塚も含まれます）。記事下部に該当スポットの紹介カードが表示されます。", en: "Select from the waypoints list (including sutra mounds) to display its info card below the post.", th: "เลือกจากรายการจุดแวะพัก (รวมถึงเนินฝังพระสูตร) เพื่อแสดงการ์ดข้อมูลสถานที่ด้านล่างบทความ" },
        noneLabel: { ja: "（なし）", en: "(none)", th: "(ไม่มี)" },
      },
      {
        name: "placeId",
        kind: "relation",
        side: true,
        to: "directory",
        label: { ja: "関連する店舗・施設", en: "Related shop or facility", th: "ร้านค้าหรือสิ่งอำนวยความสะดวกที่เกี่ยวข้อง" },
        hint: { ja: "店舗・施設一覧（店舗・トイレ・駅など）から選択すると、記事下部に施設情報と周辺施設が表示されます（任意）。", en: "Select an entry from the shops & facilities directory (shops, toilets, stations, etc.) to show its details and nearby facilities below the post (optional).", th: "เลือกจากรายการร้านค้าและสิ่งอำนวยความสะดวก (ร้านค้า ห้องน้ำ สถานี ฯลฯ) เพื่อแสดงรายละเอียดและสถานที่ใกล้เคียงท้ายบทความ (ไม่บังคับ)" },
        noneLabel: { ja: "（なし）", en: "(none)", th: "(ไม่มี)" },
      },
    ],
  },
};

/**
 * What a visitor sees of a post: no draft flag, no edit times, no other languages (the site speaks ja / en), and no account
 * id. The byline is the name typed on the post, else the profile name of whoever made it; likewise the photo.
 */
const publicOut = ({ published: _p, createdAt: _c, updatedAt: _u, translations: _t, authorUserId: _a, accountName, accountPhotoUrl, writer, ...post }: PostRow) => ({
  ...post,
  // The name typed on the post, else the picked writer, else the account that made it.
  authorNameJa: post.authorNameJa ?? writer?.nameJa ?? accountName ?? null,
  authorNameEn: post.authorNameEn ?? (post.authorNameJa ? null : (writer ? writer.nameEn : (accountName ?? null))),
  authorPhotoUrl: post.authorPhotoUrl ?? (writer ? writer.photoUrl : (accountPhotoUrl ?? null)),
});

/**
 * The list is for cards, which show a few lines: the start of the text is enough, and a whole blog of full bodies would
 * pass the size Next.js will cache. The post's own page asks for the full text.
 */
export const LIST_BODY_CHARS = 600;
const listOut = (post: PostRow) => {
  const out = publicOut(post);
  return { ...out, bodyJa: out.bodyJa.slice(0, LIST_BODY_CHARS), bodyEn: out.bodyEn === null ? null : out.bodyEn.slice(0, LIST_BODY_CHARS) };
};

/** A page as visitors get it at /p/<slug>. */
const pageOut = (p: PostRow) => ({ slug: p.slug ?? "", titleJa: p.titleJa, titleEn: p.titleEn, bodyJa: p.bodyJa, bodyEn: p.bodyEn, seoTitleJa: p.seoTitleJa ?? null, seoTitleEn: p.seoTitleEn ?? null, seoDescriptionJa: p.seoDescriptionJa ?? null, seoDescriptionEn: p.seoDescriptionEn ?? null, shareImageUrl: p.shareImageUrl ?? p.coverPhotoUrl ?? null });

/** What visitors read, no login: published posts whose day has come, newest first, one post by its id, and the pages. */
export function publicPostRoutes(getPosts: () => PostService) {
  return new Elysia({ detail: { tags: ["Content"] } })
    .get(
      "/posts",
      async ({ query, set }) => {
        publicCache(set);
        const page = await getPosts().publicPostsPage(query.tag, query.offset);
        return { ok: true as const, posts: page.posts.map(listOut), next: page.next };
      },
      { query: t.Object({ tag: t.Optional(t.String({ format: "uuid" })), offset: t.Optional(t.Numeric({ minimum: 0, maximum: 100_000 })) }) },
    )
    .get(
      "/posts/:id",
      async ({ params, set }) => {
        const post = await getPosts().publicPost(params.id);
        if (post) publicCache(set);
        return post ? { ok: true as const, post: publicOut(post) } : fail(set, 404, "not_found");
      },
      { params: uuidParams },
    )
    .get("/site-pages", async ({ set }) => {
      publicCache(set);
      return { ok: true as const, pages: (await getPosts().publicPages()).map((p) => ({ id: p.id, slug: p.slug ?? "", titleJa: p.titleJa, titleEn: p.titleEn })) };
    })
    .get(
      "/site-pages/:slug",
      async ({ params, set }) => {
        publicCache(set);
        const p = await getPosts().publicPage(params.slug);
        // An address the page had before: where it is now, so the site can send the visitor there.
        const movedTo = p ? null : await getPosts().pageRedirect(params.slug);
        return { ok: true as const, page: p ? pageOut(p) : null, movedTo };
      },
      { params: t.Object({ slug: t.String({ maxLength: 60 }) }) },
    );
}
