import { t, type Static } from "elysia";
import type { ListRow, ListStore } from "../admin-lists/list-types";
import { translationsSchema } from "../lib/schemas";

const nullable = (max: number) => t.Union([t.String({ maxLength: max }), t.Null()]);

/**
 * A trail notice as the admin writes it (CLAUDE.md, "Spot status and safety"): a title and text, the official source
 * it was taken from, the day a person last checked that source, and an optional last day. Japanese is required,
 * English falls back to it. No route means the whole trail. A draft until published.
 */
export const NOTICE_FIELDS = {
  routeId: t.Union([t.String({ format: "uuid" }), t.Null()]),
  titleJa: t.String({ minLength: 1, maxLength: 200 }),
  titleEn: nullable(200),
  bodyJa: t.String({ minLength: 1, maxLength: 5000 }),
  bodyEn: nullable(5000),
  sourceUrl: t.String({ minLength: 1, maxLength: 500 }),
  sourceNameJa: t.String({ minLength: 1, maxLength: 200 }),
  sourceNameEn: nullable(200),
  /** The other content languages (admin entry; visitors see ja / en). */
  translations: t.Optional(translationsSchema({ title: 200, body: 5000, sourceName: 200 })),
  /** YYYY-MM-DD, Japan time. */
  verifiedOn: t.String({ format: "date" }),
  /** YYYY-MM-DD; hidden from visitors after this day. null = until someone removes it. */
  expiresOn: t.Union([t.String({ format: "date" }), t.Null()]),
  /** A way or place is shut: a red mark for visitors, shown before other notices. */
  closure: t.Boolean(),
  /** A blog post or made page with more about it (a row of the posts list), or none. */
  postId: t.Optional(t.Union([t.String({ format: "uuid" }), t.Null()])),
  published: t.Boolean(),
};

/** The post a notice links to, as visitors get it: only while it is published and its day has come. */
export interface NoticeLink {
  id: string;
  kind: "post" | "page";
  /** A page's address (/p/<slug>); null for a blog post. */
  slug: string | null;
}

const noticeFields = t.Object(NOTICE_FIELDS);
export type NoticeFields = Static<typeof noticeFields>;
export type NoticeRow = ListRow & NoticeFields;

export interface NoticeStore extends ListStore<NoticeRow, NoticeFields> {
  routeExists(id: string): Promise<boolean>;
  postExists(id: string): Promise<boolean>;
  /**
   * Published notices that have not expired on `today` (YYYY-MM-DD): closures first, then the most recently checked. Each
   * carries its linked post while that post is published and dated `today` or earlier, else null.
   */
  listPublic(today: string): Promise<(NoticeRow & { post: NoticeLink | null })[]>;
}
