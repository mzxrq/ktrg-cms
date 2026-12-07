import { sql } from "drizzle-orm";
import { boolean, check, date, doublePrecision, index, integer, smallint, jsonb, numeric, pgEnum, pgTable, pgView, primaryKey, text, timestamp, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import type { OpeningHours } from "../../places/opening-hours";
import { users } from "./auth";
import { contentLocale, createdAt, updatedAt, jaRequires } from "./shared";

// The tables of this app's own feature: courses, waypoints, rallies, stamps and the places directory. Core tables
// (core.ts) may point here; nothing here points at core. Table definitions follow section 9.4 of the system design document.

/** A box on the map, in degrees (an editor's own area for a course; see routes.area). */
export type CourseArea = { west: number; south: number; east: number; north: number };

export const spotStatus = pgEnum("spot_status", ["open", "caution", "closed", "info"]);

/**
 * What a waypoint (a point on a route) is. Whether visitors can stamp there is a separate switch (`spots.stampable`),
 * not a kind: a temple or a viewpoint can be either. turn, danger and view belong to the route only; the rest use the
 * same names as the map's place categories (lib/places.ts in the web app), so toilets and rest areas show up in
 * "places nearby" on the map.
 */
export const spotKinds = [
  "temple",
  "mound",
  "view",
  "turn",
  "danger",
  "toilet",
  "rest_area",
  "drinking_water",
  "vending_machine",
  "bus_stop",
  "station",
  "parking",
  "ferry",
  "campsite",
  "other",
] as const;
export const spotKind = pgEnum("spot_kind", spotKinds);

/** How a visitor gets to or from a route: by train, bus, ferry, car or on foot. */
export const accessTypes = ["train", "bus", "ferry", "car", "walk", "other"] as const;

/** One way of getting there, shown like the Start / Goal badges: the kind, the place's name and a short note, in Japanese and English. */
export interface AccessPoint {
  type: (typeof accessTypes)[number];
  nameJa: string;
  nameEn: string | null;
  noteJa: string | null;
  noteEn: string | null;
  /** An https link for this way of getting there. */
  url?: string | null;
  /** Where the station or stop is. Shown to visitors (and used for the map hand-off) only once `checked`. */
  lat?: number | null;
  lng?: number | null;
  /** Which end of the route this serves; null = not said. */
  serves?: "start" | "end" | "both" | null;
  /** A person looked the position up in `source` and checked it on the map (needs lat, lng and a source). */
  checked?: boolean;
  source?: string | null;
}

/** A photo in a waypoint's gallery: an https link, who took it (when the license asks for a credit), and the page it came from. */
export interface SpotPhoto {
  url: string;
  credit: string | null;
  sourceUrl: string | null;
  // What the photo shows (本殿, 鳥居), shown above the credit; English falls back to Japanese. Missing on photos saved before 2026-11-17.
  nameJa?: string | null;
  nameEn?: string | null;
}

/** The switch a new waypoint starts with: on for a temple, a sutra mound, a viewpoint or "other"; off for the practical ones. */
export const stampableByDefault = (kind: (typeof spotKinds)[number]): boolean =>
  kind === "temple" || kind === "mound" || kind === "view" || kind === "other";


/**
 * A trail route (19 of them). Its words are in route_translations (Japanese required, English falls back to it).
 * Most fields are nullable so routes can be seeded as skeletons and filled in
 * through the CMS.
 */
export const routes = pgTable(
  "routes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    distanceKm: numeric("distance_km", { precision: 6, scale: 2, mode: "number" }),
    elevationGainM: integer("elevation_gain_m"),
    difficulty: text("difficulty"),
    // The mountain-grading levels: physical 1 to 10 and technical "A" to "E" (validated in the API).
    // How the Japanese name is read, shown over it as furigana (ruby).
    nameKana: text("name_kana"),
    // How to get there, in order (see AccessPoint).
    accessPoints: jsonb("access_points").$type<AccessPoint[]>().notNull().default(sql`'[]'::jsonb`),
    physicalLevel: integer("physical_level"),
    technicalLevel: text("technical_level"),
    expectedTimeMin: integer("expected_time_min"),
    // Farther than this from the course (metres), navigation offers train and bus instead of a long walk; null = the app default (5 km).
    farDistanceM: integer("far_distance_m"),
    // The box drawn for the course on the overview map, set by an editor (a course not open yet can have one too); null = the box around its checked line.
    area: jsonb("area").$type<CourseArea>(),
    // Osaka, Wakayama or Nara (validated in the API).
    prefecture: text("prefecture"),
    // How the route is walked: one_way, loop (ends where it began) or out_and_back (to a turnaround and back the same
    // way). Validated in the API; null until an admin picks one (the route page then says nothing about it).
    walkStyle: text("walk_style"),
    // The cities the course runs through, in walking order (a course can cross from one city into another).
    municipalities: text("municipalities").array().notNull().default(sql`'{}'::text[]`),
    // GeoJSON line drawn on the map.
    geometry: jsonb("geometry"),
    // Like a place's position: the line stays hidden from visitors until a person has checked it against an
    // official source (named in line_source). Changing the line cancels the check.
    lineVerified: boolean("line_verified").notNull().default(false),
    lineSource: text("line_source"),
    // YouTube only; the host is checked in the API.
    videoUrl: text("video_url"),
    // When the video was last put there or replaced (shown under it as "last updated").
    videoUpdatedAt: timestamp("video_updated_at", { withTimezone: true }),
    // Whether the uploaded video has subtitles beside it (the .vtt named like the video); the player asks for them only then.
    videoSubtitles: boolean("video_subtitles").notNull().default(false),
    // A picture of the route: an https address (an upload comes when a storage provider is chosen).
    photoUrl: text("photo_url"),
    // Who took the picture / where it comes from. Shown on it; may hold links (see the web app's rich-text format).
    photoCredit: text("photo_credit"),
    // Where the middle of the photo is (percent from the left, from the top), so each place that crops it keeps that part
    // in view; null = the middle. Both or neither.
    photoFocusX: smallint("photo_focus_x"),
    photoFocusY: smallint("photo_focus_y"),
    sortOrder: integer("sort_order").notNull().default(0),
    // A course for testing on the live site: only admins see it, walk it and stamp on it; to everyone else it and the
    // places whose home course it is do not exist (2026-12-03, user).
    adminOnly: boolean("admin_only").notNull().default(false),
    // The course's own 公開する (2026-12-07, user). Until it is set the course is listed as 準備中 by its name only and its
    // waypoints are hidden everywhere, even when they are published themselves. A new course starts unpublished.
    published: boolean("published").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("routes_distance_nonneg", sql`${t.distanceKm} is null or ${t.distanceKm} >= 0`),
    check("routes_far_range", sql`${t.farDistanceM} is null or (${t.farDistanceM} >= 500 and ${t.farDistanceM} <= 200000)`),
    check("routes_time_nonneg", sql`${t.expectedTimeMin} is null or ${t.expectedTimeMin} >= 0`),
    check(
      "routes_photo_focus_range",
      sql`(${t.photoFocusX} is null and ${t.photoFocusY} is null) or (${t.photoFocusX} between 0 and 100 and ${t.photoFocusY} between 0 and 100)`,
    ),
  ],
);

/**
 * A sutra mound (31 places: 28 numbers, three of them with two places), the place a stamp is collected. Each belongs to
 * one route (an assumption in the design doc; a join table if that changes).
 * Seeded as drafts without coordinates: coordinates are never guessed.
 */
export const spots = pgTable(
  "spots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    routeId: uuid("route_id")
      .notNull()
      .references(() => routes.id, { onDelete: "restrict" }),
    // How the Japanese name is read, typed by a person (a temple's or a mound's name is not left to a dictionary).
    nameKana: text("name_kana"),
    // Entered by an admin from an official source.
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    // True once a person has checked the position against an official source (named in position_source).
    // Until then the position is a draft: the public API does not return it and the place cannot be published.
    positionVerified: boolean("position_verified").notNull().default(false),
    positionSource: text("position_source"),
    // Check-in radius in metres.
    radiusM: integer("radius_m").notNull().default(50),
    kind: spotKind("kind").notNull().default("other"),
    // Visitors can collect a stamp here: it joins rallies, has a check-in radius and needs the site's permission to publish.
    stampable: boolean("stampable").notNull().default(false),
    // An optional visit beside the way (寄り道): the line of the route does not have to pass through it.
    stopBy: boolean("stop_by").notNull().default(false),
    // Not connected to the route at all (a mound worshipped from afar, 遥拝): shown on the map, no path drawn to it. Always also
    // stopBy, so everything that leaves a side trip out of the walk (numbers, distance, start and goal) leaves this out too.
    detached: boolean("detached").notNull().default(false),
    // The waypoint of the same course it is worshipped from (遥拝: 第1経塚 from 第4砲台, 第22経塚 from 水分神社; 2026-11-20,
    // user): the pin stays here, the stamp is checked at that waypoint's checked position, and one press there gives both.
    stampSpotId: uuid("stamp_spot_id").references((): AnyPgColumn => spots.id, { onDelete: "set null" }),
    // Unused since 2026-11-20 (#619's typed stamp point, replaced by stamp_spot_id); kept until the code that reads them is
    // gone from production, then dropped in a later migration (empty on every live place).
    stampLat: doublePrecision("stamp_lat"),
    stampLng: doublePrecision("stamp_lng"),
    photoUrl: text("photo_url"),
    photoCredit: text("photo_credit"),
    // The page the main photo was found on (Wikimedia Commons, a site), when it is not our own.
    photoSourceUrl: text("photo_source_url"),
    // A picture to use as this place's stamp, in place of the plain seal.
    stampImageUrl: text("stamp_image_url"),
    // More photos of the place, in order (the first photo above is its main one).
    photos: jsonb("photos").$type<SpotPhoto[]>().notNull().default(sql`'[]'::jsonb`),
    // The fly-along over the 3D course map (コースをたどる, 2026-11-26, user), set per waypoint in admin: whether the flight
    // stops here (null: automatic, yes for stamp places and side trips), for how many seconds (null: 5) and which of its
    // photos the card shows (null: the main one). Its own short line is spot_translations.fly_note.
    flyShow: boolean("fly_show"),
    flySeconds: smallint("fly_seconds"),
    flyPhotoUrl: text("fly_photo_url"),
    status: spotStatus("status").notNull().default("open"),
    statusUpdatedAt: timestamp("status_updated_at", { withTimezone: true }),
    // Order within the route (the design doc does not specify one).
    sortOrder: integer("sort_order").notNull().default(0),
    published: boolean("published").notNull().default(false),
    permissionConfirmed: boolean("permission_confirmed").notNull().default(false),
    // Who granted permission.
    permissionNote: text("permission_note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("spots_route_idx").on(t.routeId, t.sortOrder),
    check("spots_lat_range", sql`${t.lat} is null or ${t.lat} between -90 and 90`),
    check("spots_lng_range", sql`${t.lng} is null or ${t.lng} between -180 and 180`),
    check("spots_coordinates_together", sql`(${t.lat} is null) = (${t.lng} is null)`),
    check("spots_fly_seconds_range", sql`${t.flySeconds} is null or ${t.flySeconds} between 3 and 15`),
    check("spots_stamp_lat_range", sql`${t.stampLat} is null or ${t.stampLat} between -90 and 90`),
    check("spots_stamp_lng_range", sql`${t.stampLng} is null or ${t.stampLng} between -180 and 180`),
    check("spots_stamp_point_together", sql`(${t.stampLat} is null) = (${t.stampLng} is null)`),
    check("spots_stamp_spot_not_self", sql`${t.stampSpotId} is null or ${t.stampSpotId} <> ${t.id}`),
    check("spots_radius_positive", sql`${t.radiusM} > 0`),
    // Only publish with coordinates and confirmed site permission.
    check(
      "spots_publish_requires_coordinates",
      sql`not ${t.published} or ${t.lat} is not null`,
    ),
    check(
      "spots_publish_requires_permission",
      // Every place that visitors can open needs the site's permission, with a stamp or without (a place has its own page). An
      // info-only place (status `info`: described, nobody is sent there) needs its note instead, checked when publishing.
      sql`not ${t.published} or ${t.permissionConfirmed} or ${t.status} = 'info'`,
    ),
    check(
      "spots_publish_requires_verified_position",
      sql`not ${t.published} or ${t.positionVerified}`,
    ),
  ],
);

/**
 * A place that is also on another course (the end of one course and the start of the next). The place keeps ONE row in
 * `spots` (its home course is `spots.route_id`; its words, position, status and stamp are shared); each extra course is a
 * row here. `position` = how many of that course's own places come before it (0 = first).
 */
export const spotRoutes = pgTable(
  "spot_routes",
  {
    spotId: uuid("spot_id")
      .notNull()
      .references(() => spots.id, { onDelete: "cascade" }),
    routeId: uuid("route_id")
      .notNull()
      .references(() => routes.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.spotId, t.routeId] }), index("spot_routes_route_idx").on(t.routeId), check("spot_routes_position_not_negative", sql`${t.position} >= 0`)],
);

/**
 * Every (course, place) pair: the home course of each place plus its extra courses. Created by migration 0047; read
 * wherever "which places are on this course" is asked (course rallies, stamp progress, counts).
 */
export const routeSpots = pgView("route_spots", {
  routeId: uuid("route_id").notNull(),
  spotId: uuid("spot_id").notNull(),
}).existing();

/**
 * How a rally is made, chosen when it is created and fixed afterwards: "places" = a list of stamp places
 * (rally_spots; the sutra-mound rally is one), "course" = a list of courses (rally_routes).
 */
export const rallyKind = pgEnum("rally_kind", ["places", "course"]);

/**
 * A stamp rally (the user's model, 2026-10-19): one place gives one stamp; a course is finished when every
 * published stamp place on it is stamped. A rally of places is finished when all its places are stamped; a rally
 * of courses when every course in it is finished. Finishing is saved (course_completions, rally_completions);
 * progress before that is computed from stamps (rallies/progress.ts).
 */
export const rallies = pgTable("rallies", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: rallyKind("kind").notNull().default("course"),
  sortOrder: integer("sort_order").notNull().default(0),
  // Visitors see a rally only once an admin publishes it.
  published: boolean("published").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/**
 * The places of a rally of places (kind "places", such as the sutra-mound rally), in order; rallies of courses list
 * courses in rally_routes instead. Deleting the rally or a place removes the link; the stamps stay, they belong to
 * the visitor and the place.
 */
export const rallySpots = pgTable(
  "rally_spots",
  {
    rallyId: uuid("rally_id")
      .notNull()
      .references(() => rallies.id, { onDelete: "cascade" }),
    spotId: uuid("spot_id")
      .notNull()
      .references(() => spots.id, { onDelete: "cascade" }),
    // The place's number within this rally (1, 2, 3 ...).
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.rallyId, t.spotId] }), index("rally_spots_spot_idx").on(t.spotId)],
);

/**
 * The courses of a rally of courses, in order. A course may be in several rallies. Deleting a rally or an (empty)
 * route removes the link; stamps and completions of the course stay.
 */
export const rallyRoutes = pgTable(
  "rally_routes",
  {
    rallyId: uuid("rally_id")
      .notNull()
      .references(() => rallies.id, { onDelete: "cascade" }),
    routeId: uuid("route_id")
      .notNull()
      .references(() => routes.id, { onDelete: "cascade" }),
    // The course's number within this rally (1, 2, 3 ...).
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.rallyId, t.routeId] }), index("rally_routes_route_idx").on(t.routeId)],
);

/**
 * A visitor finished a course: every published stamp place on it was stamped (a closed place counts as done).
 * Saved once, when it happens, and kept even if a place is added to the course later.
 */
export const courseCompletions = pgTable(
  "course_completions",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    routeId: uuid("route_id")
      .notNull()
      .references(() => routes.id, { onDelete: "cascade" }),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.routeId] }), index("course_completions_route_idx").on(t.routeId)],
);

/**
 * A visitor finished a rally: every course in it (or, for the sutra-mound rally, every mound place) was finished.
 * Saved once, when it happens, and kept even if the rally gets more courses later.
 */
export const rallyCompletions = pgTable(
  "rally_completions",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rallyId: uuid("rally_id")
      .notNull()
      .references(() => rallies.id, { onDelete: "cascade" }),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.rallyId] }), index("rally_completions_rally_idx").on(t.rallyId)],
);

/**
 * A collected stamp, one per user per spot. The phone's coordinates are never
 * stored.
 */
export const stamps = pgTable(
  "stamps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    spotId: uuid("spot_id")
      .notNull()
      .references(() => spots.id, { onDelete: "restrict" }),
    method: text("method", { enum: ["gps"] }).notNull().default("gps"),
    // Plausibility checks flag a stamp for review; they never block it.
    flagged: boolean("flagged").notNull().default(false),
    flagReason: text("flag_reason"),
    // When the phone pressed the stamp, for a stamp that was queued offline and uploaded later (null: stamped online).
    // Only sanity-checked, never trusted: the award time (createdAt) stays the server's.
    scannedAt: timestamp("scanned_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: uuid("revoked_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("stamps_user_spot_uq").on(t.userId, t.spotId),
    index("stamps_spot_idx").on(t.spotId),
    // Admin review queue: flagged and not revoked.
    index("stamps_flagged_review_idx")
      .on(t.createdAt)
      .where(sql`${t.flagged} and ${t.revokedAt} is null`),
  ],
);

/** The video links a route used to have, one row each time the link is replaced or removed (newest last), so a mistake can be put back. */
export const routeVideoHistory = pgTable(
  "route_video_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    routeId: uuid("route_id").notNull().references(() => routes.id, { onDelete: "cascade" }),
    videoUrl: text("video_url").notNull(),
    replacedAt: timestamp("replaced_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("route_video_history_route_idx").on(t.routeId, t.replacedAt)],
);

export const routeTranslations = pgTable(
  "route_translations",
  {
    routeId: uuid("route_id")
      .notNull()
      .references(() => routes.id, { onDelete: "cascade" }),
    locale: contentLocale("locale").notNull(),
    name: text("name"),
    description: text("description"),
    // The story of the route, and how to get there and back.
    history: text("history"),
    access: text("access"),
    // Tips for walking it (the pamphlet's アドバイス): shoes, which signposts to watch, how often the bus runs.
    advice: text("advice"),
    // Where the words come from (出典), in this language.
    source: text("source"),
    // The video for this language (YouTube / an uploaded file). The Japanese video stays in routes.video_url; the English site shows this one when the English row has it, and the Japanese video otherwise.
    videoUrl: text("video_url"),
    // Subtitles were uploaded beside this language's video (a .vtt named like it); the player asks for them only then. Used by the English row; the Japanese video's flag is routes.video_subtitles.
    videoSubtitles: boolean("video_subtitles").notNull().default(false),
    // What the cover photo shows (金剛山の山頂, 友ヶ島の灯台), shown with its credit in the large photo view.
    photoName: text("photo_name"),
  },
  (t) => [primaryKey({ columns: [t.routeId, t.locale] }), check("route_translations_ja_name", jaRequires(t, t.name))],
);

export const spotTranslations = pgTable(
  "spot_translations",
  {
    spotId: uuid("spot_id")
      .notNull()
      .references(() => spots.id, { onDelete: "cascade" }),
    locale: contentLocale("locale").notNull(),
    name: text("name"),
    description: text("description"),
    // Its story: where the name comes from, what happened there.
    history: text("history"),
    statusNote: text("status_note"),
    // What visitors read on a place not connected to the route (empty: a default, 道からはなれた場所).
    detachedLabel: text("detached_label"),
    // The short line the fly-along's card shows here (empty: the start of the description).
    flyNote: text("fly_note"),
    source: text("source"),
    // What the main photo shows (本殿, 鳥居), shown with its credit.
    photoName: text("photo_name"),
  },
  (t) => [primaryKey({ columns: [t.spotId, t.locale] }), check("spot_translations_ja_name", jaRequires(t, t.name))],
);

export const rallyTranslations = pgTable(
  "rally_translations",
  {
    rallyId: uuid("rally_id")
      .notNull()
      .references(() => rallies.id, { onDelete: "cascade" }),
    locale: contentLocale("locale").notNull(),
    name: text("name"),
  },
  (t) => [primaryKey({ columns: [t.rallyId, t.locale] }), check("rally_translations_ja_name", jaRequires(t, t.name))],
);

/** What a place in the directory is. The same names as the waypoint kinds and the map's place categories (lib/places.ts in the web app). */
export const placeCategories = [
  "souvenir_shop",
  "restaurant",
  "cafe",
  "convenience_store",
  "toilet",
  "rest_area",
  "drinking_water",
  "vending_machine",
  "station",
  "bus_stop",
  "parking",
  "other",
] as const;
export const placeCategory = pgEnum("place_category", placeCategories);
export const placeStatus = pgEnum("place_status", ["open", "closed", "seasonal", "gone", "unknown"]);

/**
 * A place along the courses that is not a waypoint of one: a shop, a cafe, a toilet, a vending machine. Its words
 * (name, description, opening hours, closed days, address) are in place_translations. Like a waypoint it is a draft until a
 * person has checked its position and its owner's agreement to be listed (a public facility needs none: say so in the note).
 */
export const places = pgTable(
  "places",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    category: placeCategory("category").notNull().default("other"),
    // The course it is on or near; a place may be on none.
    routeId: uuid("route_id").references(() => routes.id, { onDelete: "set null" }),
    // The waypoint it is closest to (the course alone is too wide to say where on the trail).
    nearSpotId: uuid("near_spot_id").references(() => spots.id, { onDelete: "set null" }),
    // Structured hours (places/opening-hours.ts); when set, visitors read the text built from it instead of the older hours text.
    openingHours: jsonb("opening_hours").$type<OpeningHours>(),
    // How the Japanese name is read, typed by a person.
    nameKana: text("name_kana"),
    // The picture chosen for it (PLACE_ICONS in places/place-directory.ts); null draws the picture of its category.
    icon: text("icon"),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    positionVerified: boolean("position_verified").notNull().default(false),
    positionSource: text("position_source"),
    phone: text("phone"),
    website: text("website"),
    // The main photo (the first of `photos`, copied here on each save) for pins, cards and lists.
    photoUrl: text("photo_url"),
    photoCredit: text("photo_credit"),
    // Every photo of the place, in order; the first is the main one.
    photos: jsonb("photos").$type<SpotPhoto[]>().notNull().default(sql`'[]'::jsonb`),
    status: placeStatus("status").notNull().default("unknown"),
    // The day a person last checked the details (opening hours go stale).
    lastVerified: date("last_verified", { mode: "string" }),
    listingConfirmed: boolean("listing_confirmed").notNull().default(false),
    listingNote: text("listing_note"),
    published: boolean("published").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("places_route_idx").on(t.routeId),
    index("places_near_spot_idx").on(t.nearSpotId),
    check("places_lat_range", sql`${t.lat} is null or ${t.lat} between -90 and 90`),
    check("places_lng_range", sql`${t.lng} is null or ${t.lng} between -180 and 180`),
    check("places_coordinates_together", sql`(${t.lat} is null) = (${t.lng} is null)`),
    check("places_publish_requires_position", sql`not ${t.published} or (${t.lat} is not null and ${t.positionVerified})`),
    check("places_publish_requires_listing", sql`not ${t.published} or ${t.listingConfirmed}`),
  ],
);

export const placeTranslations = pgTable(
  "place_translations",
  {
    placeId: uuid("place_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    locale: contentLocale("locale").notNull(),
    name: text("name"),
    description: text("description"),
    hours: text("hours"),
    closedDays: text("closed_days"),
    address: text("address"),
  },
  (t) => [primaryKey({ columns: [t.placeId, t.locale] }), check("place_translations_ja_name", jaRequires(t, t.name))],
);
