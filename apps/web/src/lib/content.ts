import { fetchPublicPlaces, fetchPublicRallies, fetchPublicRoute, ralliesFromApi, fetchPublicRoutes, fetchPublicSpot, placeItemFromApi, isEmptyRoute, routeDetailFromApi, routeSummaryFromApi, spotDetailFromApi } from "./api-content";
import type { RouteArea } from "./map-screen";
import type { PointKind } from "./point-kinds";
import { pickText } from "./pick-text";
import { prefectureOfCity } from "./municipalities";
import { getMyStamps } from "./my-stamps";
import type { MapPlace, PlaceCategory, PlaceStatus } from "./places";
import type { InlinePlace } from "@/components/places/PlaceInline";
import type { RallyItem } from "./rally-model";
import { samplePlaces } from "./sample-places";
import { sampleRoutes, sampleSpots } from "./sample-content";
import type { Sketch } from "./sketch";
import type { FlySettings } from "./fly-along";
import type { WalkStyle } from "./walk-style";
import type { TechnicalLevel } from "./grading";
import type { AccessPoint } from "./access-points";
import type { PhotoFocus } from "./photo-focus";
import type { RideSpan } from "./elevation-profile";

// View-models for the public content screens (WBS 3.2.3, 3.2.4, 3.2.5). Each field
// mirrors a CMS column in apps/api/src/db/schema/trail.ts, so what an editor types
// in the admin (3.4.x) is exactly what appears here. Japanese is required; English is
// optional and falls back to Japanese.
//
// The three functions at the bottom read GET /routes, /routes/{id} and /spots/{id} (api-content.ts). A course
// that is still empty in the database (no line, no published place, no text) is stood in for by the sample
// course of the same number when sample content is on, so the screens can be reviewed while the admin fills
// the real ones in; the moment a course has real content, the real one wins.

export const prefectures = ["osaka", "wakayama", "nara"] as const;
export type Prefecture = (typeof prefectures)[number];

export type SpotStatus = "open" | "caution" | "closed" | "info";

export interface RouteSummary {
  id: string;
  /** Position on the trail, 1 to 19, from Tomogashima to Kamenose. */
  order: number;
  /** "soon" = no published spots yet: shown as 準備中. */
  status: "ready" | "soon";
  /** A test course only admins can see: they get a badge saying so. */
  adminOnly?: boolean;
  nameJa: string;
  nameEn: string | null;
  prefecture: Prefecture | null;
  municipalities: string[];
  distanceKm: number | null;
  elevationGainM: number | null;
  difficulty: string | null;
  nameKana: string | null;
  accessPoints: AccessPoint[];
  physicalLevel: number | null;
  technicalLevel: TechnicalLevel | null;
  expectedTimeMin: number | null;
  farDistanceM: number | null;
  /** A simplified route line for the list silhouette, when the CMS has geometry. */
  sketch: Sketch | null;
  /** Where the course is, as one round area on the home map; null until the CMS has it. */
  area: RouteArea | null;
  spotCount: number;
  /** Stamps this visitor holds on the route; null when not signed in. */
  stampedCount: number | null;
  /** A photo of the course (an address, or a path inside the site): the top of its card in the list; null when none. */
  photoUrl: string | null;
  /** Who took it / where it is from, shown with the photo (may hold links). */
  photoCredit?: string | null;
  /** What the photo shows, shown with its credit in the large view. */
  photoNameJa?: string | null;
  photoNameEn?: string | null;
  /** Where the middle of the photo is: every crop keeps it in view (null: the middle). */
  photoFocus?: PhotoFocus | null;
}

/** Where a stop is. `verified` is false for draft positions (for example clicked on Navivi's map). */
export interface SpotPosition {
  lat: number;
  lng: number;
  verified: boolean;
}

export interface SpotListItem {
  id: string;
  nameJa: string;
  nameEn: string | null;
  status: SpotStatus;
  /** What the map's sheet shows for a place, so the map needs no request per place (left out when not known). */
  descriptionJa?: string | null;
  descriptionEn?: string | null;
  statusNoteJa?: string | null;
  statusNoteEn?: string | null;
  statusUpdatedAt?: string | null;
  photoUrl?: string | null;
  photoCredit?: string | null;
  /** A picture used as this place's stamp, in place of the plain seal. */
  stampImageUrl?: string | null;
  /** The fly-along (コースをたどる) as admin set it; left out when all automatic. */
  fly?: FlySettings;
  /** Its place in the route's order together with the waypoints that have no stamp (lower comes first). */
  sortOrder?: number;
  /** What the place is (a sutra mound, a temple ...); left out when unknown. */
  kind?: PointKind;
  /** An optional visit beside the way (寄り道): drawn apart from the route. */
  stopBy?: boolean;
  /** Not connected to the route (遥拝): no path to it; always also stopBy. Left out when false. */
  detached?: boolean;
  detachedLabelJa?: string | null;
  detachedLabelEn?: string | null;
  /** The waypoint it is worshipped from (遥拝), by name: the label when none was written. */
  stampFrom?: { id: string; nameJa: string; nameEn: string | null; status?: SpotStatus; position?: { lat: number; lng: number }; radiusM?: number };
  /** A stamp can be collected here; false (or left out for sample data it is true) for a place with no stamp. */
  stampable?: boolean;
  /** The stamp radius the CMS saved for this place, in metres; left out only by sample content. */
  radiusM?: number;
  /** The walk from the stop before this one: left out for the first stop or when the line does not fit the stops. */
  fromPrev?: { km: number; minutes: number; mode?: "ferry" | "bus" | "train" | "other" };
  /** null when not signed in. */
  stamped: boolean | null;
  /** null when the CMS has no coordinates yet; the API returns them only for published spots. */
  position: SpotPosition | null;
}

/** One of a route's waypoints without a stamp (a turn, a toilet, a danger ...). */
export interface RoutePoint {
  id: string;
  kind: PointKind;
  nameJa: string;
  nameEn: string | null;
  descriptionJa: string | null;
  descriptionEn: string | null;
  photoUrl?: string | null;
  photoCredit?: string | null;
  /** Its place in the route's order together with the stamp places (lower comes first). */
  sortOrder?: number;
  /** An optional visit beside the way (寄り道): not numbered. */
  stopBy?: boolean;
  /** Not connected to the route (遥拝): no path to it; always also stopBy. Left out when false. */
  detached?: boolean;
  detachedLabelJa?: string | null;
  detachedLabelEn?: string | null;
  /** The waypoint it is worshipped from (遥拝), by name: the label when none was written. */
  stampFrom?: { id: string; nameJa: string; nameEn: string | null; status?: SpotStatus; position?: { lat: number; lng: number }; radiusM?: number };
  /** The fly-along (コースをたどる) as admin set it; left out when all automatic. */
  fly?: FlySettings;
  position: SpotPosition | null;
  /** The stamp radius the CMS saved, in metres (a 遥拝 stamp can be pressed at this point); left out by sample content. */
  radiusM?: number;
  /** Its status (案内のみ, 閉鎖中 ...) and the editor's note; left out on old data, which means open. */
  status?: SpotStatus;
  statusNoteJa?: string | null;
  statusNoteEn?: string | null;
}

export interface RouteDetail extends RouteSummary {
  descriptionJa: string | null;
  descriptionEn: string | null;
  /** The story of the route, and how to get there and back. */
  historyJa: string | null;
  historyEn: string | null;
  accessJa: string | null;
  accessEn: string | null;
  adviceJa: string | null;
  adviceEn: string | null;
  /** Where the words come from (出典); may hold links. */
  sourceJa?: string | null;
  sourceEn?: string | null;
  spots: SpotListItem[];
  /** The route's other points, in order along the way. */
  points: RoutePoint[];
  /** The path to draw on the map, in order; null until the CMS has the track (then the map joins the stops). */
  line: { lat: number; lng: number }[] | null;
  /** The elevation of each point of `line` in metres (null where unknown); null when the line carries none. */
  lineElevations?: (number | null)[] | null;
  /** The stretches of `line` that are ridden (a ferry ...), from where they start to where they end. */
  lineRides?: RideSpan[];
  /** Side trips (寄り道): the stretch out to a stop-by place, apart from the main line. */
  sideLines?: { spotId: string; line: { lat: number; lng: number }[] }[];
  /** The guidance video's address (the CMS `video_url`); only YouTube links are shown (`parseVideoUrl`). */
  videoUrl: string | null;
  /** When the video was last put there or replaced (ISO); null when not known. */
  videoUpdatedAt?: string | null;
  /** The video has subtitles beside it (a .vtt named like the video). */
  videoSubtitles?: boolean;
  /** The English-language video; the English site shows it instead of `videoUrl` (and falls back to `videoUrl` when there is none). */
  videoUrlEn?: string | null;
  videoSubtitlesEn?: boolean;
  /** When the route was last saved (ISO). */
  updatedAt?: string | null;
  /** How the route is walked, as an admin saved it; null/left out when nobody has said. */
  walkStyle?: WalkStyle | null;
}

/** One photo in a place's gallery: who took it (for a photo that is not ours) and the page it came from. */
export interface GalleryPhoto {
  url: string;
  credit: string | null;
  sourceUrl: string | null;
  /** What the photo shows (本殿, 鳥居); English falls back to Japanese. Left out on photos saved before it existed. */
  nameJa?: string | null;
  nameEn?: string | null;
}

export interface SpotDetail extends SpotListItem {
  routeId: string;
  /** The places whose stamp is pressed here right now (他の獲得できるスタンプ). Left out by sample data. */
  stampedHere?: { id: string; nameJa: string; nameEn: string | null }[];
  /** How the Japanese name is read, typed by a person. */
  nameKana?: string | null;
  routeNameJa: string;
  routeNameEn: string | null;
  descriptionJa: string | null;
  descriptionEn: string | null;
  /** Its story: where the name comes from, what happened there. */
  historyJa?: string | null;
  historyEn?: string | null;
  sourceJa?: string | null;
  sourceEn?: string | null;
  statusNoteJa: string | null;
  statusNoteEn: string | null;
  /** ISO timestamp of the last status change. */
  statusUpdatedAt: string | null;
  /** When the place was last saved (ISO). */
  updatedAt?: string | null;
  /** A photo of the place, shown at the top of its card; null when none. */
  photoUrl: string | null;
  /** What the main photo shows, shown with its credit. */
  photoNameJa?: string | null;
  photoNameEn?: string | null;
  /** More photos, in order. */
  gallery?: GalleryPhoto[];
}

export { pickText, type Picked } from "./pick-text";

export function isPrefecture(value: string | undefined): value is Prefecture {
  return prefectures.some((p) => p === value);
}

/** Every prefecture a course passes through: its own, and those of the cities, towns and villages listed for it (in walking order). */
export function prefecturesOf(route: { prefecture: Prefecture | null; municipalities: readonly string[] }): Prefecture[] {
  const found = new Set<Prefecture>();
  if (route.prefecture) found.add(route.prefecture);
  for (const city of route.municipalities) {
    const p = prefectureOfCity(city);
    if (p) found.add(p);
  }
  return [...found];
}

/** The courses that pass through every chosen prefecture (so Osaka and Nara keeps the ones that cross between them); none chosen keeps all. */
export function filterByPrefectures<T extends { prefecture: Prefecture | null; municipalities: readonly string[] }>(routes: T[], chosen: readonly Prefecture[]): T[] {
  if (chosen.length === 0) return routes;
  return routes.filter((r) => {
    const through = prefecturesOf(r);
    return chosen.every((p) => through.includes(p));
  });
}

/** `?pref=osaka,nara` as a list of known prefectures, in the order given, without repeats. */
export function parsePrefectures(raw: string | undefined): Prefecture[] {
  const out: Prefecture[] = [];
  for (const part of (raw ?? "").split(",")) if (isPrefecture(part) && !out.includes(part)) out.push(part);
  return out;
}

export function filterByPrefecture<T extends { prefecture: Prefecture | null }>(
  routes: T[],
  prefecture: Prefecture | undefined,
) {
  return prefecture ? routes.filter((r) => r.prefecture === prefecture) : routes;
}

/**
 * Sample content is for design review only. It is on by default in development and in Vercel preview
 * deployments (so all 19 courses can be looked at without touching any setting), and off in production
 * unless SHOW_SAMPLE_CONTENT=1. SHOW_SAMPLE_CONTENT=0 turns it off anywhere (to see the real empty state).
 * Every screen that shows it says so (see SampleNotice).
 */
export function sampleContentEnabled(env: { NODE_ENV?: string; VERCEL_ENV?: string; SHOW_SAMPLE_CONTENT?: string } = process.env) {
  if (env.SHOW_SAMPLE_CONTENT === "1") return true;
  if (env.SHOW_SAMPLE_CONTENT === "0") return false;
  return env.NODE_ENV === "development" || env.VERCEL_ENV === "preview";
}

// What GET /routes will return per route: no description, no spot list.
function toSummary(r: RouteDetail): RouteSummary {
  return {
    id: r.id,
    order: r.order,
    status: r.status,
    adminOnly: r.adminOnly,
    nameJa: r.nameJa,
    nameEn: r.nameEn,
    prefecture: r.prefecture,
    municipalities: r.municipalities,
    distanceKm: r.distanceKm,
    elevationGainM: r.elevationGainM,
    difficulty: r.difficulty,
    nameKana: r.nameKana,
    accessPoints: r.accessPoints,
    physicalLevel: r.physicalLevel,
    technicalLevel: r.technicalLevel,
    expectedTimeMin: r.expectedTimeMin,
    farDistanceM: r.farDistanceM,
    sketch: r.sketch,
    area: r.area,
    spotCount: r.spotCount,
    stampedCount: r.stampedCount,
    photoUrl: r.photoUrl,
  };
}

/** A place along the courses as the CMS holds it (Japanese required, English optional). */
export interface PlaceItem {
  id: string;
  category: PlaceCategory;
  nameJa: string;
  nameEn: string | null;
  nameKana?: string | null;
  /** The picture chosen for it; null or left out draws its category's. */
  icon?: string | null;
  /** The waypoint it is closest to; null or left out when none. */
  nearSpotId?: string | null;
  /** The course numbers (1 to 19) this place serves. */
  routes: number[];
  position: { lat: number; lng: number; verified: boolean };
  hoursJa: string | null;
  hoursEn: string | null;
  closedDaysJa: string | null;
  closedDaysEn: string | null;
  descriptionJa: string | null;
  descriptionEn: string | null;
  status: PlaceStatus;
  /** YYYY-MM-DD of the last check by a person; null when never. */
  lastVerified: string | null;
  /** A photo of the place (an address); null or left out when there is none. */
  photoUrl?: string | null;
  photoCredit?: string | null;
  /** Every photo, in order (the first is the one above); left out on samples. */
  photos?: GalleryPhoto[];
  addressJa?: string | null;
  addressEn?: string | null;
  phone?: string | null;
  website?: string | null;
}

/** Every place of the directory a visitor may see (plus the samples when sample content is on). */
export async function listPlaces(): Promise<PlaceItem[]> {
  const sample = sampleContentEnabled() ? samplePlaces : [];
  const [real, routes] = await Promise.all([fetchPublicPlaces(), fetchPublicRoutes()]);
  if (!real) return sample;
  // A course's number is its place in the list, as everywhere else.
  const order = new Map((routes ?? []).map((r, i) => [r.id, i + 1]));
  return [...sample, ...real.map((p) => placeItemFromApi(p, p.routeId ? (order.get(p.routeId) ?? null) : null))];
}

/** The places that serve a course. */
export async function listPlacesForRoute(order: number): Promise<PlaceItem[]> {
  return (await listPlaces()).filter((p) => p.routes.includes(order));
}

/** A place with its text chosen for the visitor's language (English falls back to Japanese). */
export function toMapPlace(locale: string, p: PlaceItem): MapPlace {
  const name = pickText(locale, p.nameJa, p.nameEn);
  return {
    id: p.id,
    category: p.category,
    icon: p.icon ?? null,
    name: name?.text ?? p.nameJa,
    nameLang: name?.lang ?? "ja",
    hours: pickText(locale, p.hoursJa, p.hoursEn)?.text ?? null,
    closedDays: pickText(locale, p.closedDaysJa, p.closedDaysEn)?.text ?? null,
    description: pickText(locale, p.descriptionJa, p.descriptionEn)?.text ?? null,
    status: p.status,
    position: { lat: p.position.lat, lng: p.position.lng },
    verified: p.position.verified,
    lastVerified: p.lastVerified,
    address: pickText(locale, p.addressJa ?? "", p.addressEn ?? null)?.text || null,
    phone: p.phone ?? null,
    website: p.website ?? null,
  };
}

/**
 * Every rally the CMS publishes (GET /rallies), with the visitor's own stamps counted in; none when the API is not
 * reachable.
 */
export async function listRallies(): Promise<RallyItem[]> {
  const real = await fetchPublicRallies();
  if (!real) return [];
  const mine = await getMyStamps();
  return ralliesFromApi(real, mine.ids, mine.at);
}

export async function listRoutes(): Promise<RouteSummary[]> {
  const sample = sampleContentEnabled();
  const [real, mine] = await Promise.all([fetchPublicRoutes(), getMyStamps()]);
  if (!real) return sample ? sampleRoutes.map(toSummary) : [];
  const out = real.map((r, i) => {
    const order = i + 1;
    const stand = sample && isEmptyRoute(r) ? sampleRoutes.find((x) => x.order === order) : undefined;
    return stand ? toSummary(stand) : routeSummaryFromApi(r, order, mine.byRoute.get(r.id) ?? 0);
  });
  if (sample) for (const s of sampleRoutes) if (s.order > real.length) out.push(toSummary(s));
  return out;
}

export async function getRoute(id: string): Promise<RouteDetail | undefined> {
  const sample = sampleContentEnabled();
  const fromSample = sample ? sampleRoutes.find((r) => r.id === id) : undefined;
  if (fromSample) return fromSample;
  const [found, all, mine] = await Promise.all([fetchPublicRoute(id), fetchPublicRoutes(), getMyStamps()]);
  if (!found || !all) return undefined;
  const order = all.findIndex((r) => r.id === id) + 1;
  return routeDetailFromApi(found.route, found.spots, order, found.points, mine.ids);
}

export async function getSpot(id: string): Promise<SpotDetail | undefined> {
  const fromSample = sampleContentEnabled() ? sampleSpots.find((s) => s.id === id) : undefined;
  if (fromSample) return fromSample;
  const spot = await fetchPublicSpot(id);
  // A place without a stamp (a toilet, a station) has a page too, to read about it; only the stamp button is left off.
  if (!spot) return undefined;
  const [route, mine] = await Promise.all([fetchPublicRoute(spot.routeId), getMyStamps()]);
  return route ? spotDetailFromApi(spot, route.route, mine.ids.has(spot.id)) : undefined;
}

/** The text names a directory place (a ::place line), so its page must load the places. */
export const mentionsPlace = (text: string | null | undefined): boolean => !!text && /^::place[ \t]/m.test(text);

/** The places a long text may name with ::place lines, by id, in the visitor's language (RichBody `places`). */
export function inlinePlaces(locale: string, places: readonly PlaceItem[]): Record<string, InlinePlace> {
  return Object.fromEntries(
    places.map((p) => {
      const name = pickText(locale, p.nameJa, p.nameEn);
      return [p.id, { id: p.id, name: name?.text ?? p.nameJa, nameLang: name?.lang ?? "ja", category: p.category, icon: p.icon ?? null, hours: pickText(locale, p.hoursJa, p.hoursEn)?.text ?? null }];
    }),
  );
}
