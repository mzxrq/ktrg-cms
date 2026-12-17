import { t, type Static } from "elysia";
import { createMemoryListStore } from "../admin-lists/list-memory-store";
import type { ListDef } from "../admin-lists/list-routes";
import { createListService } from "../admin-lists/list-service";
import { bad, ok, type ListRow, type ListRules, type ListStore } from "../admin-lists/list-types";
import type { AuditWriter } from "../audit/audit-log";
import type { KitServices } from "../auth/route-kit";

/**
 * A word a blog post can be filed under (イベント, 季節, 歴史 ...), in Japanese and English. A post picks any of them; visitors
 * see them on the post and can list the posts of one. A tag that is deleted simply stops showing on its posts.
 */
export const TAG_FIELDS = {
  nameJa: t.String({ minLength: 1, maxLength: 40 }),
  nameEn: t.Union([t.String({ maxLength: 40 }), t.Null()]),
};

const tagFields = t.Object(TAG_FIELDS);
export type TagFields = Static<typeof tagFields>;
export type TagRow = ListRow & TagFields;
export type TagStore = ListStore<TagRow, TagFields>;

export const TAG_AUDIT = { create: "tag.create", update: "tag.update", delete: "tag.delete" } as const;

/** The Japanese name is not just spaces, and a blank English one is cleared. */
export const tagRules: ListRules<TagFields> = async (fields) => {
  const out = { ...fields };
  if (out.nameJa !== undefined) {
    out.nameJa = out.nameJa.trim();
    if (out.nameJa === "") return bad("validation_failed");
  }
  if (out.nameEn !== undefined) out.nameEn = out.nameEn?.trim() || null;
  return ok(out);
};

export type TagService = ReturnType<typeof createTagService>;

export function createTagService(deps: { store: TagStore }) {
  return createListService({ store: deps.store, rules: tagRules });
}

/** In-memory tags for tests and the dev page. */
export function createMemoryTagStore(audit: AuditWriter, opts: { now?: () => Date } = {}) {
  return createMemoryListStore<TagFields>(audit, TAG_AUDIT, opts);
}

export interface TagServices extends KitServices {
  tags: TagService;
}

/** The tags as an admin list (`post.manage`), reached from the blog list like the writers. */
export const tagList: ListDef<"tags", typeof TAG_FIELDS, TagRow, TagServices> = {
  key: "tags",
  permission: "post.manage",
  fields: TAG_FIELDS,
  service: (s) => s.tags,
  ops: { create: true, edit: true, delete: true },
  ui: {
    history: true,
    title: { ja: "タグ", en: "Tags", th: "แท็ก" },
    intro: {
      ja: "ブログ記事に付与する分類タグです（イベント、季節、歴史など）。記事編集画面の「詳細」タブで設定でき、利用者はタグ別に記事を絞り込めます。",
      en: "Category tags for blog posts (events, seasons, history, etc.). Assign them on a post's \"Details\" tab so visitors can browse posts by tag.",
      th: "แท็กหมวดหมู่สำหรับบทความบล็อก (เช่น กิจกรรม ฤดูกาล ประวัติศาสตร์) เลือกได้ในแท็บ “รายละเอียด” ของบทความเพื่อให้ผู้เข้าชมกรองดูบทความตามแท็กได้",
    },
    newLabel: { ja: "新しいタグ", en: "New tag", th: "แท็กใหม่" },
    deleteWarning: { ja: "このタグを削除します。設定済みの記事からもこのタグが解除されます。よろしいですか？", en: "Delete this tag? It will be removed from all posts using it.", th: "ต้องการลบแท็กนี้หรือไม่? แท็กนี้จะถูกนำออกจากบทความทั้งหมดที่ใช้แท็กนี้อยู่" },
    titleField: "name",
    fields: [{ name: "name", kind: "bilingual", label: { ja: "タグ名", en: "Tag name", th: "ชื่อแท็ก" }, required: true }],
  },
};
