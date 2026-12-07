import type { AttentionInput } from "./attention";
import type { ErrorCode } from "../lib/api-errors";
import type { AccessPoint, CourseArea, SpotPhoto, spotKinds } from "../db/schema/trail";
import type { ROUTE_TEXT, SPOT_TEXT, Translations } from "../db/translations";
import type { LineString } from "./line";

/** A route's and a place's words in the other content languages (admin entry; visitors see ja / en). */
export type RouteTranslations = Translations<(typeof ROUTE_TEXT)[number]>;
export type SpotTranslations = Translations<(typeof SPOT_TEXT)[number]>;

export type SpotKind = (typeof spotKinds)[number];

export type Prefecture = "osaka" | "wakayama" | "nara";
export type TechnicalLevel = "A" | "B" | "C" | "D" | "E";
export type WalkStyle = "one_way" | "loop" | "out_and_back";
export type SpotStatus = "open" | "caution" | "closed" | "info";

/** A route as the admin sees it. */
export interface RouteRow {
  id: string;
  nameJa: string;
  nameEn: string | null;
  descriptionJa: string | null;
  descriptionEn: string | null;
  distanceKm: number | null;
  elevationGainM: number | null;
  difficulty: string | null;
  nameKana: string | null;
  accessPoints: AccessPoint[];
  physicalLevel: number | null;
  technicalLevel: TechnicalLevel | null;
  expectedTimeMin: number | null;
  farDistanceM: number | null;
  /** The editor's own box for the overview map (null: the automatic one). */
  area: CourseArea | null;
  prefecture: Prefecture | null;
  walkStyle: WalkStyle | null;
  /** The cities the route runs through, in walking order (empty when not entered). */
  municipalities: string[];
  geometry: LineString | null;
  /** True once a person has checked the line against an official source (lineSource). Visitors see the line only then. */
  lineVerified: boolean;
  lineSource: string | null;
  videoUrl: string | null;
  /** When the video was last put there or replaced; null for none (or from before this was kept). */
  videoUpdatedAt: Date | null;
  /** Subtitles were uploaded for this video (they sit beside it as a .vtt). */
  videoSubtitles: boolean;
  /** The English video, shown in place of `videoUrl` on the English site; null for none. */
  videoUrlEn: string | null;
  /** Subtitles were uploaded for the English video. */
  videoSubtitlesEn: boolean;
  historyJa: string | null;
  historyEn: string | null;
  accessJa: string | null;
  accessEn: string | null;
  adviceJa: string | null;
  adviceEn: string | null;
  /** Where the words come from (出典); may hold links. */
  sourceJa: string | null;
  sourceEn: string | null;
  translations: RouteTranslations;
  photoUrl: string | null;
  /** Who took the photo / where it is from, shown on it. */
  photoCredit: string | null;
  /** What the photo shows, per language. */
  photoNameJa: string | null;
  photoNameEn: string | null;
  /** Where the middle of the photo is, in percent from the left and the top (null: the middle); both or neither. */
  photoFocusX: number | null;
  photoFocusY: number | null;
  sortOrder: number;
  /** Only admins see this course and its places (a test course on the live site). */
  adminOnly: boolean;
  /** The course's own 公開する: until then it is 準備中 by name only and its places are hidden, published or not. */
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface RouteSummaryRow extends RouteRow {
  /** Waypoints with a stamp (the others are counted apart in pointCount). */
  spotCount: number;
  publishedSpotCount: number;
  pointCount: number;
}

/** A place of another course that a course also holds: the place as it is (its `routeId` is its home course), and where it sits here. */
export type SharedSpotRow = SpotRow & { position: number };

/** A waypoint of a route as the admin sees it (a stamp can be collected there when `stampable`). */
export interface SpotRow {
  id: string;
  routeId: string;
  nameJa: string;
  nameEn: string | null;
  /** How the Japanese name is read (see lib ruby markup), typed by a person. */
  nameKana: string | null;
  descriptionJa: string | null;
  descriptionEn: string | null;
  /** Its story (where the name comes from, what happened there). */
  historyJa: string | null;
  historyEn: string | null;
  lat: number | null;
  lng: number | null;
  positionVerified: boolean;
  positionSource: string | null;
  radiusM: number;
  /** What the waypoint is (see spotKinds). */
  kind: SpotKind;
  /** Visitors can collect a stamp here. */
  stampable: boolean;
  /** An optional visit beside the way (寄り道). */
  stopBy: boolean;
  /** Not connected to the route (遥拝): no path drawn to it; always also stopBy. */
  detached: boolean;
  detachedLabelJa: string | null;
  detachedLabelEn: string | null;
  /** The waypoint of the same course it is worshipped from (遥拝); its stamp is pressed there. */
  stampSpotId: string | null;
  /** A picture used as this place's stamp. */
  stampImageUrl: string | null;
  /** The fly-along (コースをたどる): stops here (null: automatic, yes for stamp places and side trips), for this many seconds
   *  (3-15, null: 5), showing this photo (one of its photos, null: the main one) and this short line (null: the description). */
  flyShow: boolean | null;
  flySeconds: number | null;
  flyPhotoUrl: string | null;
  flyNoteJa: string | null;
  flyNoteEn: string | null;
  photoUrl: string | null;
  photoCredit: string | null;
  /** The page the main photo was found on. */
  photoSourceUrl: string | null;
  photoNameJa: string | null;
  photoNameEn: string | null;
  /** More photos of the place, in order. */
  photos: SpotPhoto[];
  status: SpotStatus;
  statusNoteJa: string | null;
  statusNoteEn: string | null;
  /** Where the words come from (出典); may hold links. */
  sourceJa: string | null;
  sourceEn: string | null;
  translations: SpotTranslations;
  statusUpdatedAt: Date | null;
  sortOrder: number;
  published: boolean;
  permissionConfirmed: boolean;
  permissionNote: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** What can be set when a route is made or changed. Every field is optional on change. */
export interface RouteFields {
  nameJa: string;
  nameEn: string | null;
  descriptionJa: string | null;
  descriptionEn: string | null;
  distanceKm: number | null;
  elevationGainM: number | null;
  difficulty: string | null;
  nameKana: string | null;
  accessPoints: AccessPoint[];
  physicalLevel: number | null;
  technicalLevel: TechnicalLevel | null;
  expectedTimeMin: number | null;
  farDistanceM: number | null;
  /** The editor's own box for the overview map (null: the automatic one). */
  area: CourseArea | null;
  prefecture: Prefecture | null;
  walkStyle: WalkStyle | null;
  /** The cities the route runs through, in walking order (empty when not entered). */
  municipalities: string[];
  /** An unchecked line from the request; the service validates it. null removes the line. */
  geometry: unknown;
  lineVerified: boolean;
  lineSource: string | null;
  videoUrl: string | null;
  videoSubtitles: boolean;
  adminOnly: boolean;
  videoUrlEn: string | null;
  videoSubtitlesEn: boolean;
  historyJa: string | null;
  historyEn: string | null;
  accessJa: string | null;
  accessEn: string | null;
  adviceJa: string | null;
  adviceEn: string | null;
  sourceJa: string | null;
  sourceEn: string | null;
  translations: RouteTranslations;
  photoUrl: string | null;
  photoCredit: string | null;
  photoNameJa: string | null;
  photoNameEn: string | null;
  /** Where the middle of the photo is, in percent from the left and the top (null: the middle); both or neither. */
  photoFocusX: number | null;
  photoFocusY: number | null;
}

export interface SpotFields {
  nameJa: string;
  nameEn: string | null;
  nameKana: string | null;
  descriptionJa: string | null;
  descriptionEn: string | null;
  /** Its story (where the name comes from, what happened there). */
  historyJa: string | null;
  historyEn: string | null;
  lat: number | null;
  lng: number | null;
  positionVerified: boolean;
  positionSource: string | null;
  radiusM: number;
  kind: SpotKind;
  stampable: boolean;
  /** An optional visit beside the way (寄り道). */
  stopBy: boolean;
  /** Not connected to the route (遥拝): no path drawn to it; always also stopBy. */
  detached: boolean;
  detachedLabelJa: string | null;
  detachedLabelEn: string | null;
  /** The waypoint of the same course it is worshipped from (遥拝); its stamp is pressed there. */
  stampSpotId: string | null;
  /** A picture used as this place's stamp. */
  stampImageUrl: string | null;
  /** The fly-along (コースをたどる): stops here (null: automatic, yes for stamp places and side trips), for this many seconds
   *  (3-15, null: 5), showing this photo (one of its photos, null: the main one) and this short line (null: the description). */
  flyShow: boolean | null;
  flySeconds: number | null;
  flyPhotoUrl: string | null;
  flyNoteJa: string | null;
  flyNoteEn: string | null;
  photoUrl: string | null;
  photoCredit: string | null;
  /** The page the main photo was found on. */
  photoSourceUrl: string | null;
  photoNameJa: string | null;
  photoNameEn: string | null;
  /** More photos of the place, in order. */
  photos: SpotPhoto[];
  status: SpotStatus;
  statusNoteJa: string | null;
  statusNoteEn: string | null;
  sourceJa: string | null;
  sourceEn: string | null;
  translations: SpotTranslations;
  permissionConfirmed: boolean;
  permissionNote: string | null;
}

/** What the store keeps: the route line is already checked and simplified. */
export type StoredRouteFields = Omit<RouteFields, "geometry"> & { geometry: LineString | null; videoUpdatedAt?: Date | null };

export type Result<T> = { ok: true; value: T } | { ok: false; reason: ErrorCode };

/**
 * Storage for routes and places. Every change takes the acting admin and writes its audit row
 * itself (in the same transaction for the database), so a change and its record cannot part.
 */
export interface ContentStore {
  listRoutes(): Promise<RouteSummaryRow[]>;
  /** Every route with its own waypoints, only what the attention list reads, in a fixed few queries. */
  listForAttention(): Promise<AttentionInput[]>;
  /** `spots` are the course's own places; `shared` are places of other courses it also holds (see SharedSpotRow). */
  /** `sharedWith`: for each of the course's own places that is also on other courses, those courses' ids. */
  getRoute(id: string): Promise<{ route: RouteRow; spots: SpotRow[]; shared: SharedSpotRow[]; sharedWith: Record<string, string[]> } | null>;
  getSpot(id: string): Promise<SpotRow | null>;
  /** The admin-only courses (usually none). A place whose home course is one of them is hidden with it. */
  adminOnlyRouteIds(): Promise<Set<string>>;
  /** The courses not published yet (下書き). A place whose home course is one of them is hidden from everyone. */
  draftRouteIds(): Promise<Set<string>>;
  /** Every published place of every route (for the status poll). */
  listPublishedSpots(): Promise<SpotRow[]>;
  /** Waypoints (drafts too) with a position inside the box, at most `limit` (the admin's one map); `alsoOn`: the other courses holding each. */
  spotsInBox(box: CourseArea, limit: number): Promise<(SpotRow & { alsoOn: string[] })[]>;

  createRoute(actor: string, fields: Partial<StoredRouteFields> & { nameJa: string }): Promise<RouteRow>;
  /** `expected` is the updatedAt the editor loaded: a different value means someone saved first. */
  updateRoute(actor: string, id: string, expected: Date, changes: Partial<StoredRouteFields>): Promise<RouteRow | "conflict" | null>;
  /** The course's own 公開する / 公開をやめる, only if it is still the version the editor saw (`expected`); audited. */
  setRoutePublished(actor: string, id: string, expected: Date, published: boolean): Promise<RouteRow | "conflict" | null>;
  reorderRoutes(actor: string, ids: string[]): Promise<boolean>;
  /** `withPlaces`: a test course (admin only) goes with its waypoints; one also on another course moves home there. */
  deleteRoute(actor: string, id: string, withPlaces?: boolean): Promise<"ok" | "has_places" | "not_found">;
  /** The video links the route had before, newest first, each once. */
  videoHistory(routeId: string, limit: number): Promise<string[]>;

  /** Also adds the place to its route's course rally (never to the mound rally). */
  createSpot(actor: string, routeId: string, fields: Partial<SpotFields> & { nameJa: string }): Promise<SpotRow | null>;
  updateSpot(actor: string, id: string, expected: Date, changes: Partial<SpotFields>): Promise<SpotRow | "conflict" | "has_stamps" | null>;
  setPublished(actor: string, id: string, published: boolean): Promise<SpotRow | null>;
  /** What was done to a route and its places, newest first (ids only, like the audit log). */
  routeHistory(routeId: string, limit: number): Promise<{ id: string; action: string; targetType: string; targetId: string | null; actorUserId: string | null; createdAt: Date }[]>;
  /** Every published place of a route back to draft in one transaction (one audit row each); the places changed, or null for no such route. */
  unpublishRouteSpots(actor: string, routeId: string): Promise<SpotRow[] | null>;
  deleteSpot(actor: string, id: string): Promise<"ok" | "has_stamps" | "not_found">;
  reorderSpots(actor: string, routeId: string, ids: string[]): Promise<boolean>;
  /** Also put a place of another course on this course, after `position` of this course's own places (0 = first); again moves it. */
  shareSpot(actor: string, spotId: string, routeId: string, position: number): Promise<"ok" | "not_found" | "same_route">;
  /** Take the place off this course (it stays on its home course); false when it was not shared here. */
  unshareSpot(actor: string, spotId: string, routeId: string): Promise<boolean>;
}
