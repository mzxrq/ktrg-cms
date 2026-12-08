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
    title: { ja: "記事とページ", en: "Posts and pages" },
    intro: {
      ja: "ブログの記事と、自分でつくるページです。記事はブログに、ページは「/p/アドレス」に出ます。「公開する」にチェックを入れ、「日付」の日になると、訪れる人に表示されます。",
      en: "Blog posts, and pages you make yourself. A post appears in the blog, a page at /p/<address>. It shows once it is published and its date has arrived.",
    },
    newLabel: { ja: "新しい記事・ページ", en: "New post or page" },
    deleteWarning: { ja: "この記事を削除します。よろしいですか？（写真のファイルは残ります）", en: "Delete this post? (The photo files themselves are kept.)" },
    titleField: "title",
    fields: [
      { name: "title", kind: "bilingual", label: { ja: "見出し", en: "Title" }, required: true },
      {
        name: "kind",
        kind: "select",
        label: { ja: "種類", en: "Type" },
        options: [
          { value: "post", label: { ja: "ブログ記事", en: "Blog post" } },
          { value: "page", label: { ja: "ページ", en: "Page" } },
        ],
        required: true,
        inList: {},
      },
      {
        name: "slug",
        kind: "text",
        label: { ja: "ページのアドレス（ページだけ）", en: "Page address (pages only)" },
        hint: { ja: "半角の小文字・数字・ハイフンだけ。例：access-guide（サイトでは /p/access-guide になります）。ブログ記事では使いません。", en: "Lower-case letters, digits and hyphens, e.g. access-guide (the page is then at /p/access-guide). Not used for a blog post." },
        inList: { text: { ja: "/p/{value}", en: "/p/{value}" } },
      },
      {
        name: "body",
        kind: "bilingual-long",
        label: { ja: "本文", en: "Text" },
        required: true,
      },
      {
        name: "publishedOn",
        kind: "date",
        side: true,
        label: { ja: "日付", en: "Date" },
        hint: { ja: "記事の日付です。この日になるまで、訪れる人には表示されません。", en: "The date of the post. Visitors do not see it until this day arrives." },
        required: true,
        inList: { text: { ja: "{value}", en: "{value}" } },
      },
      {
        name: "published",
        kind: "boolean",
        side: true,
        label: { ja: "公開する（訪れる人に見せる）", en: "Publish (show to visitors)" },
        inList: { yes: { ja: "公開中", en: "Published" }, no: { ja: "下書き", en: "Draft" } },
      },
      {
        name: "unpublishOn",
        kind: "date",
        side: true,
        label: { ja: "公開を終える日", en: "Stop showing on" },
        hint: { ja: "この日から、訪れる人には表示されなくなります。空のままなら、ずっと表示されます。", en: "From this day visitors no longer see it. Left empty, it stays." },
      },
      {
        name: "seoTitle",
        kind: "bilingual",
        side: true,
        label: { ja: "検索・共有用のタイトル", en: "Title for search and sharing" },
        hint: { ja: "検索結果やSNSで共有したときに出るタイトルです。空のままなら見出しが使われます。", en: "Shown in search results and when shared. Left empty, the title is used." },
      },
      {
        name: "seoDescription",
        kind: "bilingual",
        side: true,
        label: { ja: "検索・共有用の説明", en: "Description for search and sharing" },
        hint: { ja: "検索結果やSNSで出る短い説明です（120文字くらいまで）。空のままなら本文の始めが使われます。", en: "A short line for search results and shares (about 120 characters). Left empty, the start of the text is used." },
      },
      {
        name: "shareImageUrl",
        kind: "image",
        side: true,
        label: { ja: "共有用の画像", en: "Image for sharing" },
        hint: { ja: "SNSで共有したときに出る画像です。空のままなら上の写真が使われます。", en: "Shown when the link is shared. Left empty, the photo at the top is used." },
      },
      {
        name: "coverPhotoUrl",
        kind: "image",
        side: true,
        label: { ja: "上の写真", en: "Photo at the top" },
        hint: { ja: "アップロードするか、https:// で始まるリンクを入れてください。空でもかまいません。", en: "Upload one, or paste a link starting with https://. It may be left empty." },
      },
      {
        name: "coverCredit",
        kind: "text",
        side: true,
        label: { ja: "写真の出どころ", en: "Photo credit" },
        hint: {
          ja: "写真の上に ℹ︎ と一緒に表示されます。リンクは [表示する文字](https://…) の形で書けます。",
          en: "Shown on the photo with an ℹ︎. A link is written [text](https://…).",
        },
      },
      {
        name: "authorId",
        kind: "relation",
        side: true,
        to: "authors",
        label: { ja: "書いた人", en: "Written by" },
        hint: { ja: "ふつうは「自分」のままで、ログイン中のアカウントのプロフィール（名前と写真）が使われます。ゲストの書き手やキャラクターで出したいときは、一覧から選びます（「書き手」の画面で足せます）。", en: "Usually left as yourself: the profile (name and photo) of the account you are logged in with. To post as a guest writer or a character, choose one from the list (add them under Writers)." },
        noneLabel: { ja: "自分（ログイン中のアカウント）", en: "Me (the account I am logged in with)" },
      },
      {
        name: "authorName",
        kind: "bilingual",
        side: true,
        label: { ja: "名前を直接入れる（ふだんは空のまま）", en: "Type a name instead (usually left empty)" },
        hint: { ja: "この記事だけ別の名前にしたいときに入れます。上の「書いた人」より優先されます。空のままでかまいません。", en: "For a one-off name on this post only; it wins over \"Written by\" above. May be left empty." },
      },
      { name: "authorPhotoUrl", kind: "image", side: true, label: { ja: "書いた人の写真", en: "Author's photo" }, hint: { ja: "空のままにすると、プロフィールの写真が使われます。", en: "Left empty, the profile photo is used." } },
      { name: "tagIds", kind: "relations", side: true, to: "tags", label: { ja: "タグ", en: "Tags" }, hint: { ja: "あてはまるものを選びます（いくつでも）。タグは「タグを管理する」でつくります。", en: "Pick any that fit. Tags are made in Manage tags." } },
      { name: "routeId", kind: "route", side: true, label: { ja: "この記事のコース", en: "The course this post is about" }, noneLabel: { ja: "（なし）", en: "(none)" } },
      {
        name: "spotId",
        kind: "relation",
        side: true,
        to: "places",
        label: { ja: "この記事の経由地・経塚", en: "The waypoint or sutra mound this post is about" },
        hint: { ja: "経由地の一覧から選びます（経塚も経由地です）。記事の下に、その場所のカードが出ます。", en: "Choose from the waypoints list (a sutra mound is a waypoint). A card for it is shown under the post." },
        noneLabel: { ja: "（なし）", en: "(none)" },
      },
      {
        name: "placeId",
        kind: "relation",
        side: true,
        to: "directory",
        label: { ja: "この記事の場所", en: "The place this post is about" },
        hint: { ja: "場所の一覧（お店・トイレ・駅など）から選ぶと、記事の下に、その場所の詳しい情報と、近くの場所が出ます。空でもかまいません。", en: "Choose one from the places directory (shops, toilets, stations ...) and its details and the places near it are shown under the post. It may be left empty." },
        noneLabel: { ja: "（なし）", en: "(none)" },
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
