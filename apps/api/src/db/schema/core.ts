import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { contentLocale, createdAt, updatedAt, jaRequires } from "./shared";
import { places, routes, spots } from "./trail";

// The tables any app built on this CMS keeps: posts, notices, banners, the audit log, settings, visit counts, furigana and
// photo details. shortcut: blog_posts (routes, spots, places) and trail_notices (routes) still point at this app's tables;
// a second app would move those links to its own join tables (a migration, ask first).

/**
 * A dated trail notice (a closure, a hazard, a seasonal condition) with an official source and an expiry, entered by
 * an admin after checking that source. A draft until published. No route means the whole trail.
 */
export const trailNotices = pgTable(
  "trail_notices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    routeId: uuid("route_id").references(() => routes.id, { onDelete: "cascade" }),
    // Official source; required.
    sourceUrl: text("source_url").notNull(),
    // Days (YYYY-MM-DD, Japan time); the column names are older than the switch from timestamps to days.
    // The day a person last checked the source; its age is always shown to visitors.
    verifiedOn: date("verified_at", { mode: "string" }).notNull(),
    // Hidden after this day; null means no expiry.
    expiresOn: date("expires_at", { mode: "string" }),
    // A way or place is shut: visitors see a red mark, and it comes before other notices.
    closure: boolean("closure").notNull().default(false),
    // A blog post or a made page with more about the news (2026-12-04, user); visitors get it only while it is published.
    // Kept as none when the post is deleted.
    postId: uuid("post_id").references((): AnyPgColumn => blogPosts.id, { onDelete: "set null" }),
    published: boolean("published").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("trail_notices_route_idx").on(t.routeId, t.expiresOn)],
);

/** A word furigana is drawn over, and its reading in marked-up form ("葛城{かつらぎ}山{さん}"). One row per word. */
export const furiganaWords = pgTable("furigana_words", {
  id: uuid("id").primaryKey().defaultRandom(),
  word: text("word").notNull().unique(),
  reading: text("reading").notNull(),
  // A dictionary's suggestion that no person has approved yet: visitors never get it. A person's word (typed, approved or
  // corrected) is false.
  pending: boolean("pending").notNull().default(false),
  // Shown to every visitor reading Japanese, furigana setting on or off: a very hard word or a four-character idiom.
  always: boolean("always").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Someone a blog post can be "written by" besides the account that made it (a guest writer, the team, a mascot). */
export const blogAuthors = pgTable("blog_authors", {
  id: uuid("id").primaryKey().defaultRandom(),
  nameJa: text("name_ja").notNull(),
  nameEn: text("name_en"),
  photoUrl: text("photo_url"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** A tag blog posts can be filed under (see posts/tag-list.ts). */
export const blogTags = pgTable("blog_tags", {
  id: uuid("id").primaryKey().defaultRandom(),
  nameJa: text("name_ja").notNull(),
  nameEn: text("name_en"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** A visitor's comment under a post. Held (`pending`) until a staff member approves it; `hidden` is kept but not shown. */
export const blogComments = pgTable(
  "blog_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    postId: uuid("post_id").notNull().references(() => blogPosts.id, { onDelete: "cascade" }),
    // Deleting the account deletes its comments: a comment can hold a name or a phone number the writer meant to take back.
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    status: text("status", { enum: ["pending", "approved", "hidden"] }).notNull().default("pending"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("blog_comments_post_idx").on(t.postId, t.status, t.createdAt)],
);

/** A photo in the carousel at the top of the home page, in `sort_order`. A draft until published. Its words (the
 * description read out by screen readers) are in banner_translations. */
export const banners = pgTable("banners", {
  id: uuid("id").primaryKey().defaultRandom(),
  // An https link to the photo (uploaded to R2, or pasted).
  imageUrl: text("image_url").notNull(),
  imageCredit: text("image_credit"),
  sortOrder: integer("sort_order").notNull().default(0),
  published: boolean("published").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/**
 * A blog post. Its words (title, body, the author's name) are in blog_post_translations. A draft until published,
 * and hidden until `published_on` arrives, so a post can be written early and appear on the day it is dated.
 * The body may hold the markers of the web app's rich text (links, footnotes, headings, lists, photos).
 */
export const blogPosts = pgTable(
  "blog_posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // An https link to the photo at the top of the post (uploaded to R2, or pasted).
    coverPhotoUrl: text("cover_photo_url"),
    coverCredit: text("cover_credit"),
    // A free-text byline, never a link to an account: no account email can reach a public answer this way.
    authorPhotoUrl: text("author_photo_url"),
    // The place of the directory the post is about (its details and the places near it are shown under the text); kept as
    // none when that place is deleted.
    placeId: uuid("place_id").references(() => places.id, { onDelete: "set null" }),
    // A route and a waypoint (or sutra mound) the post is about: shown as cards under the text. Kept as none when deleted.
    routeId: uuid("route_id").references(() => routes.id, { onDelete: "set null" }),
    spotId: uuid("spot_id").references(() => spots.id, { onDelete: "set null" }),
    // Who made the post: their profile name and photo are the byline unless the post names someone else. Never sent out.
    // The writer picked for the post (a row of blog_authors), or none: then the byline is the account that made it.
    authorId: uuid("author_id").references(() => blogAuthors.id, { onDelete: "set null" }),
    authorUserId: uuid("author_user_id").references(() => users.id, { onDelete: "set null" }),
    // The day the post is dated and from which visitors see it (YYYY-MM-DD, Japan time).
    publishedOn: date("published_on", { mode: "string" }).notNull(),
    // A blog post (in the blog, dated, with comments) or a page (at /p/<slug>, never in the blog).
    kind: text("kind", { enum: ["post", "page"] }).notNull().default("post"),
    // A page's address, lower-case letters, digits and hyphens; null for a post.
    slug: text("slug").unique(),
    // The tags of the post (blog_tags ids). An array, not a join table: a post has a few, and a deleted tag is skipped on reading.
    tagIds: uuid("tag_ids").array().notNull().default(sql`'{}'::uuid[]`),
    published: boolean("published").notNull().default(false),
    // The day from which visitors no longer see it (YYYY-MM-DD, Japan time); none = no end (2026-12-07, user).
    unpublishOn: date("unpublish_on", { mode: "string" }),
    // The picture a link to it shows when shared (SNS, chat); none = the photo at the top (2026-12-07, user).
    shareImageUrl: text("share_image_url"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  // The public list asks for published posts dated today or earlier, newest first.
  (t) => [index("blog_posts_public_idx").on(t.published, t.publishedOn)],
);

/** Append-only record of admin actions. User ids only: no names or emails. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Kept (as null) if the actor's account is deleted.
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    // For example spot.status.change
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_log_created_idx").on(t.createdAt),
    index("audit_log_actor_idx").on(t.actorUserId),
    index("audit_log_target_idx").on(t.targetType, t.targetId),
  ],
);

/**
 * A page's old address, kept when its address changes, so links to it still arrive (2026-12-07, user). An old address
 * taken again by a page stops being a redirect.
 */
export const pageRedirects = pgTable("page_redirects", {
  oldSlug: text("old_slug").primaryKey(),
  postId: uuid("post_id")
    .notNull()
    .references(() => blogPosts.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
});

/**
 * Copies of admin-list rows (2026-12-07, user: version restore and trash). Before a row is changed its old self is kept
 * (`edit`, newest 30 per row), and a deleted row is kept for 30 days (`delete`, the trash); the store prunes as it writes.
 * Only content lists opt in (ListUi.history): never accounts, stamps or comments, so no personal data is copied.
 */
export const itemSnapshots = pgTable(
  "item_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    listKey: text("list_key").notNull(),
    itemId: uuid("item_id").notNull(),
    reason: text("reason").notNull(),
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
    // Kept (as null) if the actor's account is deleted.
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    check("item_snapshots_reason", sql`${t.reason} in ('edit', 'delete')`),
    index("item_snapshots_item_idx").on(t.listKey, t.itemId, t.createdAt),
    index("item_snapshots_trash_idx").on(t.listKey, t.reason, t.createdAt),
  ],
);

/*
 * The words of routes, places, rallies and notices, one row per language (ja / en, the user_locale enum).
 * Japanese is required: its row always exists and has a name (body for a notice), which the checks enforce
 * for the row. English is optional, and every English field falls back to the Japanese one when read.
 * A row goes with its owner.
 */

export const trailNoticeTranslations = pgTable(
  "trail_notice_translations",
  {
    trailNoticeId: uuid("trail_notice_id")
      .notNull()
      .references(() => trailNotices.id, { onDelete: "cascade" }),
    locale: contentLocale("locale").notNull(),
    title: text("title"),
    body: text("body"),
    sourceName: text("source_name"),
  },
  (t) => [
    primaryKey({ columns: [t.trailNoticeId, t.locale] }),
    check("trail_notice_translations_ja_body", jaRequires(t, t.body)),
    check("trail_notice_translations_ja_title", jaRequires(t, t.title)),
  ],
);

export const bannerTranslations = pgTable(
  "banner_translations",
  {
    bannerId: uuid("banner_id")
      .notNull()
      .references(() => banners.id, { onDelete: "cascade" }),
    locale: contentLocale("locale").notNull(),
    alt: text("alt"),
  },
  (t) => [primaryKey({ columns: [t.bannerId, t.locale] }), check("banner_translations_ja_alt", jaRequires(t, t.alt))],
);

export const blogPostTranslations = pgTable(
  "blog_post_translations",
  {
    blogPostId: uuid("blog_post_id")
      .notNull()
      .references(() => blogPosts.id, { onDelete: "cascade" }),
    locale: contentLocale("locale").notNull(),
    title: text("title"),
    body: text("body"),
    authorName: text("author_name"),
    // What search engines and shared links show; none = the title and the start of the text (2026-12-07, user).
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
  },
  (t) => [
    primaryKey({ columns: [t.blogPostId, t.locale] }),
    check("blog_post_translations_ja_title", jaRequires(t, t.title)),
    check("blog_post_translations_ja_body", jaRequires(t, t.body)),
  ],
);

/** Settings for the whole site, one named value each (see site-settings/): the map style visitors see, and later others. */
export const siteSettings = pgTable("site_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
});

/**
 * Page views counted per day, per place the visit came from (see visits/): an approximate country, region and city taken
 * from the connection, and the page. Only counts: no IP address, no account, no time of day, nothing about one person.
 * Empty text means "unknown".
 */
export const visitCounts = pgTable(
  "visit_counts",
  {
    day: date("day").notNull(),
    country: text("country").notNull(),
    region: text("region").notNull(),
    city: text("city").notNull(),
    path: text("path").notNull(),
    views: integer("views").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.country, t.region, t.city, t.path] }), index("visit_counts_path_idx").on(t.path, t.day)],
);

/**
 * One row per page view (see visits/), for export and reports. No IP address, account, visitor id or user agent: the
 * user agent is reduced to device, os and browser before it gets here. Empty text means "unknown".
 */
export const visitEvents = pgTable(
  "visit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    at: timestamp("at", { withTimezone: true }).notNull(),
    path: text("path").notNull(),
    visitor: text("visitor", { enum: ["new", "repeat", ""] }).notNull(),
    entry: boolean("entry").notNull(),
    device: text("device", { enum: ["mobile", "tablet", "desktop"] }).notNull(),
    os: text("os", { enum: ["iOS", "Android", "Windows", "macOS", "Linux", "other"] }).notNull(),
    browser: text("browser", { enum: ["Chrome", "Safari", "Edge", "Firefox", "Samsung Internet", "LINE", "other"] }).notNull(),
    country: text("country").notNull(),
    region: text("region").notNull(),
    city: text("city").notNull(),
  },
  (t) => [index("visit_events_at_idx").on(t.at)],
);

/** Monthly totals of raw visit rows that were deleted after 2 years (see reports/). */
export const visitMonthly = pgTable(
  "visit_monthly",
  {
    month: text("month").notNull(),
    dimension: text("dimension").notNull(),
    value: text("value").notNull(),
    views: integer("views").notNull(),
  },
  (t) => [primaryKey({ columns: [t.month, t.dimension, t.value] })],
);

/**
 * The monthly report email: its switch and recipients, and which months were sent. Not in site_settings on purpose:
 * that table is copied around as content, and this one holds email addresses.
 */
export const reportSettings = pgTable("report_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

/**
 * The details of one photo, kept with the photo so every form that uses it can fill them in (user, 2026-12-01): who
 * took it or where it is from (`credit`), the page it came from, and what it shows in Japanese and English. Keyed by the
 * photo's address, the same value forms store in photo_url and photos[].url. Set in the photo library; a form save also
 * writes the values it has (the newest non-empty value wins, a blank never erases one).
 */
export const photoDetails = pgTable("photo_details", {
  url: text("url").primaryKey(),
  credit: text("credit"),
  sourceUrl: text("source_url"),
  nameJa: text("name_ja"),
  nameEn: text("name_en"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
