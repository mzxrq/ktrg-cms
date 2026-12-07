import type { ErrorCode } from "../lib/api-errors";
import { stampableByDefault } from "../db/schema/trail";
import { cleanTranslations } from "../db/translations";
import { isHttpsUrl, isPhotoUrl, withWikimedia } from "../lib/https-url";
import { attention } from "./attention";
import { isAllowedVideoUrl } from "./video-url";
import { lineLengthKm, parseLine, plainLine, ridesOf, sideLinesOf, simplifyLine, sketchOf, type LineString, type Ride } from "./line";
import type {
  ContentStore,
  Prefecture,
  TechnicalLevel,
  Result,
  WalkStyle,
  RouteFields,
  RouteRow,
  RouteSummaryRow,
  SpotFields,
  SharedSpotRow,
  SpotRow,
  SpotStatus,
  StoredRouteFields,
} from "./content-types";

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const bad = (reason: ErrorCode): Result<never> => ({ ok: false, reason });

/** A place as visitors see it: the position is there only once a person has checked it. */
export interface PublicSpot {
  id: string;
  routeId: string;
  nameJa: string;
  nameEn: string | null;
  /** How the Japanese name is read (marked-up or plain hiragana), or null. */
  nameKana: string | null;
  descriptionJa: string | null;
  descriptionEn: string | null;
  /** Its story: where the name comes from, what happened there. */
  historyJa: string | null;
  historyEn: string | null;
  position: { lat: number; lng: number; verified: true } | null;
  radiusM: number;
  kind: SpotRow["kind"];
  /** A stamp can be collected here (only then does the place have a page of its own). */
  stampable: boolean;
  /** An optional visit beside the way (寄り道). */
  stopBy: boolean;
  detached: boolean;
  detachedLabelJa: string | null;
  detachedLabelEn: string | null;
  /** The waypoint it is worshipped from (遥拝), where its stamp is pressed: published and with a checked position, else null. */
  stampFrom: { id: string; nameJa: string; nameEn: string | null; position: { lat: number; lng: number }; radiusM: number; status: SpotStatus } | null;
  /** The places whose stamp is pressed here right now (他の獲得できるスタンプ). */
  stampedHere: { id: string; nameJa: string; nameEn: string | null }[];
  stampImageUrl: string | null;
  /** The fly-along (コースをたどる): see SpotRow. Null means automatic / 5 s / the main photo / the description. */
  flyShow: boolean | null;
  flySeconds: number | null;
  flyPhotoUrl: string | null;
  flyNoteJa: string | null;
  flyNoteEn: string | null;
  photoUrl: string | null;
  photoCredit: string | null;
  photoSourceUrl: string | null;
  photoNameJa: string | null;
  photoNameEn: string | null;
  sourceJa: string | null;
  sourceEn: string | null;
  /** More photos of the place, in order, each with who took it when that is known. */
  photos: SpotRow["photos"];
  status: SpotRow["status"];
  statusNoteJa: string | null;
  statusNoteEn: string | null;
  statusUpdatedAt: Date | null;
  sortOrder: number;
  updatedAt: Date;
}

export interface PublicRoute {
  id: string;
  nameJa: string;
  nameEn: string | null;
  descriptionJa: string | null;
  descriptionEn: string | null;
  distanceKm: number | null;
  elevationGainM: number | null;
  difficulty: string | null;
  nameKana: string | null;
  accessPoints: RouteRow["accessPoints"];
  physicalLevel: number | null;
  technicalLevel: TechnicalLevel | null;
  expectedTimeMin: number | null;
  farDistanceM: number | null;
  prefecture: Prefecture | null;
  walkStyle: WalkStyle | null;
  municipalities: string[];
  videoUrl: string | null;
  videoUpdatedAt: Date | null;
  videoSubtitles: boolean;
  videoUrlEn: string | null;
  videoSubtitlesEn: boolean;
  updatedAt: Date;
  historyJa: string | null;
  historyEn: string | null;
  accessJa: string | null;
  accessEn: string | null;
  adviceJa: string | null;
  adviceEn: string | null;
  sourceJa: string | null;
  sourceEn: string | null;
  photoUrl: string | null;
  photoCredit: string | null;
  photoNameJa: string | null;
  photoNameEn: string | null;
  /** Where the middle of the photo is, in percent from the left and the top (null: the middle); both or neither. */
  photoFocusX: number | null;
  photoFocusY: number | null;
  sortOrder: number;
  /** Only admins are ever sent such a course (a test course on the live site). */
  adminOnly: boolean;
  /** "soon" until at least one place is published. */
  status: "ready" | "soon";
  publishedSpotCount: number;
  sketch: [lng: number, lat: number, ele?: number][] | null;
  /** The drawn line (the detail only). */
  line: LineString | null;
  /** Side trips (寄り道) to published places, each a stretch out from the route (the detail only). */
  sideLines: { spotId: string; coordinates: LineString["coordinates"] }[];
  /** Stretches that are ridden (ferry, bus ...), with the minutes the editor gave: they replace the walking estimate to that place. */
  rides: { spotId: string; mode: Ride["mode"]; minutes: number; start: [number, number]; end: [number, number] }[];
  /** Corners of the box around the line, for the overview map. */
  bounds: { west: number; south: number; east: number; north: number } | null;
}

/** Japan with some margin (the same box the route line is held to), and no bigger than about 220 km each way. */
export function areaOk(a: { west: number; south: number; east: number; north: number }): boolean {
  const { west, south, east, north } = a;
  return [west, south, east, north].every(Number.isFinite) && west >= 122 && east <= 154 && south >= 20 && north <= 46 && west < east && south < north && east - west <= 2.5 && north - south <= 2;
}

function boundsOf(line: LineString | null): PublicRoute["bounds"] {
  if (!line) return null;
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const [lng, lat] of line.coordinates) {
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  return { west, south, east, north };
}

/** A station position nobody has checked is not shown (like a place or a line): the visitor gets the name and notes only. */
export function publicAccessPoint(p: RouteRow["accessPoints"][number]): RouteRow["accessPoints"][number] {
  if (p.checked) return p;
  const { lat: _lat, lng: _lng, source: _source, ...rest } = p;
  return rest;
}

/** What a coming-soon course keeps from visitors: its name and numbers are listed, its reading is still a draft. */
const NOT_YET_PUBLIC: Partial<PublicRoute> = {
  descriptionJa: null,
  descriptionEn: null,
  accessPoints: [],
  videoUrl: null,
  videoUpdatedAt: null,
  videoSubtitles: false,
  videoUrlEn: null,
  videoSubtitlesEn: false,
  historyJa: null,
  historyEn: null,
  accessJa: null,
  accessEn: null,
  adviceJa: null,
  adviceEn: null,
  sourceJa: null,
  sourceEn: null,
};

function toPublicRoute(r: RouteRow, publishedSpotCount: number, withLine: boolean, visibleSpotIds: ReadonlySet<string> = new Set()): PublicRoute {
  // A line nobody has checked is not shown: not the line, not its silhouette, not the box around it.
  const shown = r.lineVerified ? r.geometry : null;
  return {
    id: r.id,
    nameJa: r.nameJa,
    nameEn: r.nameEn,
    descriptionJa: r.descriptionJa,
    descriptionEn: r.descriptionEn,
    distanceKm: r.distanceKm,
    elevationGainM: r.elevationGainM,
    difficulty: r.difficulty,
    nameKana: r.nameKana,
    accessPoints: r.accessPoints.map(publicAccessPoint),
    physicalLevel: r.physicalLevel,
    technicalLevel: r.technicalLevel,
    expectedTimeMin: r.expectedTimeMin,
    farDistanceM: r.farDistanceM,
    prefecture: r.prefecture,
    walkStyle: r.walkStyle,
    municipalities: r.municipalities,
    videoUrl: r.videoUrl,
    videoUpdatedAt: r.videoUpdatedAt,
    videoSubtitles: r.videoSubtitles,
    videoUrlEn: r.videoUrlEn,
    videoSubtitlesEn: r.videoSubtitlesEn,
    updatedAt: r.updatedAt,
    historyJa: r.historyJa,
    historyEn: r.historyEn,
    accessJa: r.accessJa,
    accessEn: r.accessEn,
    adviceJa: r.adviceJa,
    adviceEn: r.adviceEn,
    sourceJa: r.sourceJa,
    sourceEn: r.sourceEn,
    photoUrl: r.photoUrl,
    photoCredit: r.photoCredit,
    photoNameJa: r.photoNameJa,
    photoNameEn: r.photoNameEn,
    photoFocusX: r.photoFocusX,
    photoFocusY: r.photoFocusY,
    sortOrder: r.sortOrder,
    adminOnly: r.adminOnly,
    // A course is open only once it is published itself and has a published stamp place (2026-12-07).
    status: r.published && publishedSpotCount > 0 ? "ready" : "soon",
    publishedSpotCount,
    sketch: shown ? sketchOf(shown) : null,
    line: withLine && shown ? plainLine(shown) : null,
    sideLines: withLine && shown ? sideLinesOf(shown, visibleSpotIds) : [],
    rides: withLine && shown ? ridesOf(shown, visibleSpotIds) : [],
    // The editor's own box wins; else the box around the checked line (none while the line is hidden).
    bounds: r.area ?? boundsOf(shown),
    ...(publishedSpotCount > 0 ? {} : NOT_YET_PUBLIC),
  };
}

/**
 * A course's own places in order with the places it shares with other courses put in at their `position` (after that
 * many of its own; past the end means last), numbered 1..n so every reader sees one order.
 */
export function withShared(own: SpotRow[], shared: SharedSpotRow[]): SpotRow[] {
  const sorted = [...own].sort((a, b) => a.sortOrder - b.sortOrder);
  const out: SpotRow[] = [];
  for (let i = 0; i <= sorted.length; i++) {
    out.push(...shared.filter((s) => Math.min(s.position, sorted.length) === i));
    if (i < sorted.length) out.push(sorted[i]!);
  }
  return out.map((s, i) => ({ ...s, sortOrder: i + 1 }));
}

/** The 遥拝 waypoint as visitors may see it: only a published one with a checked position. */
const stampFromOf = (from: SpotRow | null | undefined): PublicSpot["stampFrom"] =>
  from && from.published && from.positionVerified && from.lat !== null && from.lng !== null
    ? { id: from.id, nameJa: from.nameJa, nameEn: from.nameEn, position: { lat: from.lat, lng: from.lng }, radiusM: from.radiusM, status: from.status }
    : null;

/** The places whose stamp is pressed at this waypoint right now (遥拝 always, any other place while closed), for its page. */
const stampedAt = (id: string, places: SpotRow[]): PublicSpot["stampedHere"] =>
  places
    .filter((p) => p.published && p.stampable && p.stampSpotId === id && p.status !== "info" && (p.detached || p.status === "closed"))
    .map((p) => ({ id: p.id, nameJa: p.nameJa, nameEn: p.nameEn }));

function toPublicSpot(s: SpotRow, from?: SpotRow | null, here: PublicSpot["stampedHere"] = []): PublicSpot {
  const showPosition = s.positionVerified && s.lat !== null && s.lng !== null;
  return {
    id: s.id,
    routeId: s.routeId,
    nameJa: s.nameJa,
    nameEn: s.nameEn,
    nameKana: s.nameKana,
    descriptionJa: s.descriptionJa,
    descriptionEn: s.descriptionEn,
    historyJa: s.historyJa,
    historyEn: s.historyEn,
    position: showPosition ? { lat: s.lat!, lng: s.lng!, verified: true } : null,
    radiusM: s.radiusM,
    kind: s.kind,
    stampable: s.stampable,
    stopBy: s.stopBy,
    detached: s.detached,
    detachedLabelJa: s.detachedLabelJa,
    detachedLabelEn: s.detachedLabelEn,
    stampFrom: stampFromOf(from),
    stampedHere: here,
    stampImageUrl: s.stampImageUrl,
    flyShow: s.flyShow,
    flySeconds: s.flySeconds,
    flyPhotoUrl: s.flyPhotoUrl,
    flyNoteJa: s.flyNoteJa,
    flyNoteEn: s.flyNoteEn,
    photoUrl: s.photoUrl,
    photoCredit: s.photoCredit,
    photoSourceUrl: s.photoSourceUrl,
    photoNameJa: s.photoNameJa,
    photoNameEn: s.photoNameEn,
    sourceJa: s.sourceJa,
    sourceEn: s.sourceEn,
    photos: s.photos,
    status: s.status,
    statusNoteJa: s.statusNoteJa,
    statusNoteEn: s.statusNoteEn,
    statusUpdatedAt: s.statusUpdatedAt,
    sortOrder: s.sortOrder,
    updatedAt: s.updatedAt,
  };
}


/** Blank text becomes null (an optional field left empty). */
/** The cities of a route as saved: trimmed, blanks dropped, and a city that repeats the one before it dropped; the order is kept. */
export function cleanCities(list: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of list) {
    const city = raw.trim();
    if (city !== "" && city !== out[out.length - 1]) out.push(city);
  }
  return out;
}

const text = (v: string | null | undefined): string | null | undefined =>
  v === undefined ? undefined : v === null ? null : v.trim() === "" ? null : v.trim();

/** `photoHosts` (PHOTO_HOSTS): when not empty, photos may only come from these host names. */
/**
 * What still stops a place with a position from being public: an info-only place (status `info`: described, nobody is sent
 * there, no stamp) needs its note (the "no entry" wording). Publishing is itself the check of position and permission (2026-12-07, user:
 * the content is pre-approved), so 公開する sets both flags.
 */
export function publishGap(s: { status: string; statusNoteJa: string | null }): "note_required" | null {
  return s.status === "info" && !(s.statusNoteJa ?? "").trim() ? "note_required" : null;
}

export function createContentService(deps: { store: ContentStore; photoHosts?: readonly string[]; publicRoutesTtlMs?: number }) {
  const { store } = deps;
  // shortcut: the public route list (which reads every route's line to draw its silhouette) is kept per process for
  // `publicRoutesTtlMs`, so a change shows up there after at most that long; precompute sketch/bounds columns if it must be instant.
  let routesCache: { at: number; value: Promise<PublicRoute[]> } | null = null;
  // The status poll reads every published place, so it shares the same short per-process cache.
  /**
   * The courses whose places the public never sees: every unpublished one (下書き, for everyone: admins check a draft in the
   * editor) and, unless an admin asks (`preview`), the admin-only ones. A place whose home course is one of them is hidden.
   */
  const hiddenRoutes = async (preview = false): Promise<Set<string>> => {
    const [drafts, adminOnly] = await Promise.all([store.draftRouteIds(), preview ? new Set<string>() : store.adminOnlyRouteIds()]);
    return new Set([...drafts, ...adminOnly]);
  };
  const listStatuses = async (preview = false) => {
    const hidden = await hiddenRoutes(preview);
    return store.listPublishedSpots().then((rows) =>
      rows.filter((s) => !hidden.has(s.routeId)).map((s) => ({ id: s.id, status: s.status, statusNoteJa: s.statusNoteJa, statusNoteEn: s.statusNoteEn, statusUpdatedAt: s.statusUpdatedAt })),
    );
  };
  let statusCache: { at: number; value: ReturnType<typeof listStatuses> } | null = null;
  const photoHosts = withWikimedia(deps.photoHosts ?? []);

  /** Turn a request's route fields into what the store keeps, or say what is wrong. */
  function prepareRoute(input: Partial<RouteFields>): Result<Partial<StoredRouteFields>> {
    const out: Partial<StoredRouteFields> = {};
    if (input.nameJa !== undefined) {
      const n = input.nameJa.trim();
      if (!n) return bad("validation_failed");
      out.nameJa = n;
    }
    for (const k of ["nameEn", "descriptionJa", "descriptionEn", "difficulty", "nameKana", "historyJa", "historyEn", "accessJa", "accessEn", "adviceJa", "adviceEn", "sourceJa", "sourceEn", "photoCredit", "photoNameJa", "photoNameEn"] as const) {
      const v = text(input[k]);
      if (v !== undefined) out[k] = v;
    }
    if (input.municipalities !== undefined) out.municipalities = cleanCities(input.municipalities);
    if (input.translations !== undefined) out.translations = cleanTranslations(input.translations);
    if (input.distanceKm !== undefined) out.distanceKm = input.distanceKm;
    if (input.elevationGainM !== undefined) out.elevationGainM = input.elevationGainM;
    if (input.expectedTimeMin !== undefined) out.expectedTimeMin = input.expectedTimeMin;
    if (input.farDistanceM !== undefined) out.farDistanceM = input.farDistanceM;
    if (input.area !== undefined) {
      if (input.area !== null && !areaOk(input.area)) return bad("validation_failed");
      out.area = input.area;
    }
    if (input.accessPoints !== undefined) {
      // A row with no Japanese name is an empty row left in the form: dropped. The rest are trimmed.
      const rows: NonNullable<StoredRouteFields["accessPoints"]> = [];
      for (const p of input.accessPoints) {
        if (p.nameJa.trim() === "") continue;
        const url = text(p.url) ?? null;
        if (url !== null && !isHttpsUrl(url)) return bad("validation_failed");
        const lat = p.lat ?? null;
        const lng = p.lng ?? null;
        const source = text(p.source) ?? null;
        // "Checked" means a person looked the position up in a named source: it needs both numbers and the source.
        if (p.checked && (lat === null || lng === null || source === null)) return bad("validation_failed");
        if ((lat === null) !== (lng === null)) return bad("validation_failed");
        rows.push({
          type: p.type, nameJa: p.nameJa.trim(), nameEn: text(p.nameEn) ?? null, noteJa: text(p.noteJa) ?? null, noteEn: text(p.noteEn) ?? null,
          ...(url ? { url } : {}),
          ...(lat !== null && lng !== null ? { lat, lng } : {}),
          ...(p.serves ? { serves: p.serves } : {}),
          ...(p.checked ? { checked: true } : {}),
          ...(source ? { source } : {}),
        });
      }
      out.accessPoints = rows;
    }
    if (input.physicalLevel !== undefined) out.physicalLevel = input.physicalLevel;
    if (input.technicalLevel !== undefined) out.technicalLevel = input.technicalLevel;
    if (input.prefecture !== undefined) out.prefecture = input.prefecture;
    if (input.walkStyle !== undefined) out.walkStyle = input.walkStyle;
    if (input.videoUrl !== undefined) {
      const v = text(input.videoUrl);
      if (v && !isAllowedVideoUrl(v, photoHosts)) return bad("invalid_video_url");
      out.videoUrl = v;
    }
    if (input.videoSubtitles !== undefined) out.videoSubtitles = input.videoSubtitles;
    if (input.adminOnly !== undefined) out.adminOnly = input.adminOnly;
    if (input.videoUrlEn !== undefined) {
      const v = text(input.videoUrlEn);
      if (v && !isAllowedVideoUrl(v, photoHosts)) return bad("invalid_video_url");
      out.videoUrlEn = v;
    }
    if (input.videoSubtitlesEn !== undefined) out.videoSubtitlesEn = input.videoSubtitlesEn;
    if (input.photoUrl !== undefined) {
      const v = text(input.photoUrl);
      if (v && !isPhotoUrl(v, photoHosts)) return bad("invalid_photo_url");
      out.photoUrl = v;
    }
    // The photo's middle: both numbers or neither, sent together.
    if (input.photoFocusX !== undefined || input.photoFocusY !== undefined) {
      const [x, y] = [input.photoFocusX, input.photoFocusY];
      if (x === undefined || y === undefined || (x === null) !== (y === null)) return bad("validation_failed");
      out.photoFocusX = x;
      out.photoFocusY = y;
    }
    if (input.lineVerified !== undefined) out.lineVerified = input.lineVerified;
    {
      const v = text(input.lineSource);
      if (v !== undefined) out.lineSource = v;
    }
    if (input.geometry !== undefined) {
      if (input.geometry === null) out.geometry = null;
      else {
        const parsed = parseLine(input.geometry);
        if (!parsed.ok) return bad("invalid_line");
        // The legs are the editor's own copy and keep their detail; the line everyone else reads is cut down.
        out.geometry = { ...simplifyLine(parsed.line, 2000), ...(parsed.line.legs ? { legs: parsed.line.legs } : {}) };
        // The distance follows the line unless the admin typed one in the same save. Measured before the line is
        // simplified: cutting corners would make a winding route read shorter than it is.
        if (input.distanceKm === undefined) out.distanceKm = lineLengthKm(parsed.line);
      }
    }
    return ok(out);
  }

  function prepareSpot(input: Partial<SpotFields>): Result<Partial<SpotFields>> {
    const out: Partial<SpotFields> = {};
    if (input.nameJa !== undefined) {
      const n = input.nameJa.trim();
      if (!n) return bad("validation_failed");
      out.nameJa = n;
    }
    for (const k of ["nameEn", "nameKana", "descriptionJa", "descriptionEn", "historyJa", "historyEn", "statusNoteJa", "statusNoteEn", "permissionNote", "positionSource", "sourceJa", "sourceEn", "photoCredit", "photoNameJa", "photoNameEn", "detachedLabelJa", "detachedLabelEn", "flyNoteJa", "flyNoteEn"] as const) {
      const v = text(input[k]);
      if (v !== undefined) out[k] = v;
    }
    if (input.translations !== undefined) out.translations = cleanTranslations(input.translations);
    if (input.lat !== undefined) out.lat = input.lat;
    if (input.lng !== undefined) out.lng = input.lng;
    if (input.stampSpotId !== undefined) out.stampSpotId = input.stampSpotId;
    if (input.radiusM !== undefined) out.radiusM = input.radiusM;
    if (input.status !== undefined) out.status = input.status;
    if (input.kind !== undefined) out.kind = input.kind;
    if (input.stampable !== undefined) out.stampable = input.stampable;
    if (input.stopBy !== undefined) out.stopBy = input.stopBy;
    if (input.detached !== undefined) out.detached = input.detached;
    // A place not connected to the route is always a side trip; one that is no longer a side trip is not detached either.
    if (out.detached === true) out.stopBy = true;
    if (out.stopBy === false) out.detached = false;
    if (input.photoUrl !== undefined) {
      const v = text(input.photoUrl);
      if (v && !isPhotoUrl(v, photoHosts)) return bad("invalid_photo_url");
      out.photoUrl = v;
    }
    if (input.photoSourceUrl !== undefined) {
      const v = text(input.photoSourceUrl);
      if (v && !isHttpsUrl(v)) return bad("invalid_photo_url");
      out.photoSourceUrl = v;
    }
    if (input.stampImageUrl !== undefined) {
      const v = text(input.stampImageUrl);
      if (v && !isPhotoUrl(v, photoHosts)) return bad("invalid_photo_url");
      out.stampImageUrl = v;
    }
    if (input.flyShow !== undefined) out.flyShow = input.flyShow;
    if (input.flySeconds !== undefined) out.flySeconds = input.flySeconds;
    if (input.flyPhotoUrl !== undefined) {
      const v = text(input.flyPhotoUrl);
      if (v && !isPhotoUrl(v, photoHosts)) return bad("invalid_photo_url");
      out.flyPhotoUrl = v;
    }
    if (input.photos !== undefined) {
      const photos: NonNullable<SpotFields["photos"]> = [];
      for (const p of input.photos) {
        const url = p.url.trim();
        const sourceUrl = text(p.sourceUrl) ?? null;
        if (!isPhotoUrl(url, photoHosts) || (sourceUrl !== null && !isHttpsUrl(sourceUrl))) return bad("invalid_photo_url");
        photos.push({ url, credit: text(p.credit) ?? null, sourceUrl, nameJa: text(p.nameJa) ?? null, nameEn: text(p.nameEn) ?? null });
      }
      out.photos = photos;
    }
    if (input.permissionConfirmed !== undefined) out.permissionConfirmed = input.permissionConfirmed;
    if (input.positionVerified !== undefined) out.positionVerified = input.positionVerified;
    // A position is both numbers or neither.
    if ((out.lat === undefined) !== (out.lng === undefined)) return bad("validation_failed");
    if ((out.lat === null) !== (out.lng === null)) return bad("validation_failed");
    return ok(out);
  }

  const date = (d: Date | string) => (d instanceof Date ? d : new Date(d));

  /**
   * A 遥拝 link is a waypoint of the same course, not the place itself, and one step only: the waypoint it points to has no
   * link of its own, and a place others are worshipped from cannot get one.
   */
  async function stampFromOk(routeId: string, spotId: string | null, target: string | null): Promise<Result<true>> {
    if (target === null) return ok(true);
    if (target === spotId) return bad("validation_failed");
    const found = await store.getRoute(routeId);
    const to = found?.spots.find((s) => s.id === target);
    if (!to || to.stampSpotId !== null) return bad("validation_failed");
    if (spotId !== null && found!.spots.some((s) => s.stampSpotId === spotId)) return bad("validation_failed");
    return ok(true);
  }

  return {
    // ---- admin: routes -------------------------------------------------------------------
    listRoutes: (): Promise<RouteSummaryRow[]> => store.listRoutes(),

    /** Routes and waypoints with something missing (an unchecked line, no English name, no photo ...). */
    attention: async () => attention(await store.listForAttention()),
    getRoute: (id: string) => store.getRoute(id),

    async createRoute(actor: string, input: Partial<RouteFields> & { nameJa: string }): Promise<Result<RouteRow>> {
      const p = prepareRoute(input);
      if (!p.ok) return p;
      return ok(await store.createRoute(actor, { ...p.value, nameJa: p.value.nameJa!, ...(p.value.videoUrl ? { videoUpdatedAt: new Date() } : {}) }));
    },

    async updateRoute(actor: string, id: string, expected: Date | string, input: Partial<RouteFields>): Promise<Result<RouteRow>> {
      const p = prepareRoute(input);
      if (!p.ok) return p;
      const current = await store.getRoute(id);
      if (!current) return bad("not_found");
      const changes = p.value;
      // Redrawing the line cancels the check on it, unless the same save checks it again.
      if (changes.geometry !== undefined && changes.lineVerified === undefined) changes.lineVerified = false;
      if ((changes.lineVerified ?? current.route.lineVerified) === true) {
        if (!(changes.lineSource !== undefined ? changes.lineSource : current.route.lineSource)) return bad("source_required");
        if ((changes.geometry !== undefined ? changes.geometry : current.route.geometry) === null) return bad("invalid_line");
      }
      // The video counts as updated when its address changes (put there, replaced, or removed).
      if (changes.videoUrl !== undefined && changes.videoUrl !== current.route.videoUrl) {
        changes.videoUpdatedAt = changes.videoUrl ? new Date() : null;
        // Subtitles belong to the file: another video has none until they are uploaded for it.
        if (changes.videoSubtitles === undefined) changes.videoSubtitles = false;
      }
      if (changes.videoUrlEn !== undefined && changes.videoUrlEn !== current.route.videoUrlEn && changes.videoSubtitlesEn === undefined) changes.videoSubtitlesEn = false;
      const r = await store.updateRoute(actor, id, date(expected), changes);
      if (r === null) return bad("not_found");
      if (r === "conflict") return bad("conflict");
      return ok(r);
    },

    async reorderRoutes(actor: string, ids: string[]): Promise<Result<true>> {
      return (await store.reorderRoutes(actor, ids)) ? ok(true) : bad("validation_failed");
    },

    async deleteRoute(actor: string, id: string, withPlaces = false): Promise<Result<true>> {
      const r = await store.deleteRoute(actor, id, withPlaces);
      return r === "ok" ? ok(true) : bad(r === "has_places" ? "route_has_places" : "not_found");
    },

    // ---- admin: places -------------------------------------------------------------------
    async createSpot(actor: string, routeId: string, input: Partial<SpotFields> & { nameJa: string }): Promise<Result<SpotRow>> {
      const p = prepareSpot(input);
      if (!p.ok) return p;
      if (p.value.stampSpotId) {
        const linked = await stampFromOk(routeId, null, p.value.stampSpotId);
        if (!linked.ok) return linked;
      }
      if (p.value.positionVerified) {
        if (!p.value.positionSource) return bad("source_required");
        if (p.value.lat === undefined || p.value.lat === null) return bad("no_coordinates");
      }
      // The stamp switch starts from the kind unless the request sets it.
      const stampable = p.value.stampable ?? stampableByDefault(p.value.kind ?? "other");
      const s = await store.createSpot(actor, routeId, { ...p.value, stampable, nameJa: p.value.nameJa! });
      return s ? ok(s) : bad("not_found");
    },

    async updateSpot(actor: string, id: string, expected: Date | string, input: Partial<SpotFields>): Promise<Result<SpotRow>> {
      const p = prepareSpot(input);
      if (!p.ok) return p;
      const current = await store.getSpot(id);
      if (!current) return bad("not_found");
      const moved = p.value.lat !== undefined && (p.value.lat !== current.lat || p.value.lng !== current.lng);
      if (p.value.stampSpotId !== undefined) {
        const linked = await stampFromOk(current.routeId, id, p.value.stampSpotId);
        if (!linked.ok) return linked;
      }
      const changes: Partial<SpotFields> = { ...p.value };
      // Moving a place cancels the check on its position, unless the same save checks it again.
      if (moved && p.value.positionVerified === undefined) changes.positionVerified = false;
      const verifiedNow = changes.positionVerified ?? current.positionVerified;
      if (changes.positionVerified === true) {
        if (!(changes.positionSource ?? current.positionSource)) return bad("source_required");
        if ((changes.lat !== undefined ? changes.lat : current.lat) === null) return bad("no_coordinates");
      }
      if (current.published) {
        // A published place must keep passing every publish rule.
        if (!verifiedNow) return bad("position_not_verified");
        // The table's CHECK keeps a published place's permission; refuse here rather than fail in the write.
        if (changes.permissionConfirmed === false) return bad("permission_required");
        const gap = publishGap({
          status: changes.status ?? current.status,
          statusNoteJa: changes.statusNoteJa !== undefined ? changes.statusNoteJa : current.statusNoteJa,
        });
        if (gap) return bad(gap);
        if (changes.lat === null) return bad("no_coordinates");
      }
      const r = await store.updateSpot(actor, id, date(expected), changes);
      if (r === null) return bad("not_found");
      if (r === "conflict") return bad("conflict");
      if (r === "has_stamps") return bad("spot_has_stamps");
      return ok(r);
    },

    async publishSpot(actor: string, id: string): Promise<Result<SpotRow>> {
      const s = await store.getSpot(id);
      if (!s) return bad("not_found");
      if (s.lat === null || s.lng === null) return bad("no_coordinates");
      const gap = publishGap(s);
      if (gap) return bad(gap);
      const r = await store.setPublished(actor, id, true);
      if (!r) return bad("not_found");
      // The store re-checks the same rules inside the write; a place changed in between stays unpublished.
      return r.published ? ok(r) : bad("conflict");
    },

    async unpublishSpot(actor: string, id: string): Promise<Result<SpotRow>> {
      const r = await store.setPublished(actor, id, false);
      return r ? ok(r) : bad("not_found");
    },

    /**
     * The course's own 公開する. The editor's four required checks are checked again here (コース名（日本語）, 説明文（日本語）,
     * a checked line, a published stamp place on it), and only the version the editor saw (`expected`) goes live.
     */
    async publishRoute(actor: string, id: string, expected: string): Promise<Result<RouteRow>> {
      const found = await store.getRoute(id);
      if (!found) return bad("not_found");
      const r = found.route;
      // A place lent by another hidden course does not open this one; this course's own places count while it is a draft.
      const hidden = await hiddenRoutes();
      const stampPlace = withShared(found.spots, found.shared).some((s) => s.published && s.stampable && s.status !== "info" && (s.routeId === id || !hidden.has(s.routeId)));
      const filled = (v: string | null) => (v ?? "").trim() !== "";
      if (!filled(r.nameJa) || !filled(r.descriptionJa) || !r.geometry || !r.lineVerified || !stampPlace) return bad("route_not_ready");
      const row = await store.setRoutePublished(actor, id, date(expected), true);
      if (row === null) return bad("not_found");
      if (row === "conflict") return bad("conflict");
      return ok(row);
    },

    /** 公開をやめる: the course goes back to 準備中 and its places leave the site with it (they keep their own 公開). */
    async unpublishRoute(actor: string, id: string, expected: string): Promise<Result<RouteRow>> {
      const row = await store.setRoutePublished(actor, id, date(expected), false);
      if (row === null) return bad("not_found");
      if (row === "conflict") return bad("conflict");
      return ok(row);
    },

    /** The latest 50 things done to a route or its places: what, when, and by whom (an account id). */
    routeHistory: (routeId: string) => store.routeHistory(routeId, 50),
    videoHistory: (routeId: string) => store.videoHistory(routeId, 20),

    /** Takes every published place of a route off the site at once; the route stays in the list as coming soon. */
    async unpublishRouteSpots(actor: string, routeId: string): Promise<Result<SpotRow[]>> {
      const r = await store.unpublishRouteSpots(actor, routeId);
      return r ? ok(r) : bad("not_found");
    },

    async deleteSpot(actor: string, id: string): Promise<Result<true>> {
      const r = await store.deleteSpot(actor, id);
      return r === "ok" ? ok(true) : bad(r === "has_stamps" ? "spot_has_stamps" : "not_found");
    },

    /** Put a place of another course on this one too (`position`: after that many of this course's own places; 0 = first). */
    async shareSpot(actor: string, spotId: string, routeId: string, position = 0): Promise<Result<true>> {
      const r = await store.shareSpot(actor, spotId, routeId, position);
      return r === "ok" ? ok(true) : bad(r === "not_found" ? "not_found" : "validation_failed");
    },

    async unshareSpot(actor: string, spotId: string, routeId: string): Promise<Result<true>> {
      return (await store.unshareSpot(actor, spotId, routeId)) ? ok(true) : bad("not_found");
    },

    async reorderSpots(actor: string, routeId: string, ids: string[]): Promise<Result<true>> {
      return (await store.reorderSpots(actor, routeId, ids)) ? ok(true) : bad("validation_failed");
    },

    // ---- public --------------------------------------------------------------------------
    /** The admin-only courses: everything public leaves them (and the places whose home course they are) out. */
    adminOnlyRouteIds: () => store.adminOnlyRouteIds(),
    /** Every course whose places are hidden from the public (see hiddenRoutes); rallies leave them out too. */
    hiddenRouteIds: (preview = false) => hiddenRoutes(preview),

    /**
     * All routes, ready or coming soon, in walking order. Admin-only courses only with `preview` (an admin asking); that
     * answer is never kept here, so the shared copy never holds one.
     */
    publicRoutes(preview = false): Promise<PublicRoute[]> {
      const all = () => store.listRoutes().then((rows) => rows.filter((r) => preview || !r.adminOnly).map((r) => toPublicRoute(r, r.publishedSpotCount, false)));
      if (preview) return all();
      const ttl = deps.publicRoutesTtlMs ?? 0;
      if (ttl > 0 && routesCache && Date.now() - routesCache.at < ttl) return routesCache.value;
      const value = all();
      if (ttl > 0) {
        routesCache = { at: Date.now(), value };
        value.catch(() => (routesCache = null)); // never keep a failure
      }
      return value;
    },

    /** The route, its published stamp places, and its published navigation points (turns, toilets, danger ...). */
    async publicRoute(id: string, preview = false): Promise<{ route: PublicRoute; spots: PublicSpot[]; points: PublicSpot[] } | null> {
      const found = await store.getRoute(id);
      if (!found || (found.route.adminOnly && !preview)) return null;
      // A place lent by a hidden course (admin-only or 下書き) stays hidden on this one too (read only when the course borrows places).
      const hidden = found.shared.length > 0 ? await hiddenRoutes(preview) : new Set<string>();
      const published = withShared(found.spots, found.shared).filter((s) => s.published && !hidden.has(s.routeId));
      const stamps = published.filter((s) => s.stampable);
      const points = published.filter((s) => !s.stampable);
      // A side trip is shown only once the place it leads to is published, like the place itself.
      const byId = new Map(found.spots.map((s) => [s.id, s]));
      const pub = (s: SpotRow) => toPublicSpot(s, s.stampSpotId ? byId.get(s.stampSpotId) : null, stampedAt(s.id, found.spots));
      // A 下書き course is 準備中 whatever its places are: none of them is public yet.
      const ready = found.route.published ? stamps.filter((s) => s.status !== "info").length : 0;
      // A 準備中 course shows only its name, numbers, photo and line: none of its waypoints yet (CLAUDE.md).
      return { route: toPublicRoute(found.route, ready, true, new Set(published.map((s) => s.id))), spots: ready > 0 ? stamps.map(pub) : [], points: ready > 0 ? points.map(pub) : [] };
    },

    /** Status of every published place, nothing else: small enough to poll every minute. */
    async publicSpotStatuses(preview = false) {
      if (preview) return listStatuses(true);
      const ttl = deps.publicRoutesTtlMs ?? 0;
      if (ttl > 0 && statusCache && Date.now() - statusCache.at < ttl) return statusCache.value;
      const value = listStatuses();
      if (ttl > 0) {
        statusCache = { at: Date.now(), value };
        value.catch(() => (statusCache = null)); // never keep a failure
      }
      return value;
    },

    /** A draft place looks like a missing one. */
    async publicSpot(id: string, preview = false): Promise<PublicSpot | null> {
      const s = await store.getSpot(id);
      if (!s || !s.published) return null;
      if ((await hiddenRoutes(preview)).has(s.routeId)) return null;
      const from = s.stampSpotId ? await store.getSpot(s.stampSpotId) : null;
      // Only a waypoint can have places stamped at it; one more read for those (same course, see stampFromOk).
      const course = s.stampSpotId ? null : await store.getRoute(s.routeId);
      // On a 準備中 course only a ready stamp place is public; the rest (points, info-only places) wait like the course's details.
      const ready = (x: { published: boolean; stampable: boolean; status: string }) => x.published && x.stampable && x.status !== "info";
      if (course && !ready(s) && !course.spots.some(ready)) return null;
      const here = course ? stampedAt(s.id, course.spots) : [];
      return toPublicSpot(s, from, here);
    },
  };
}

export type ContentService = ReturnType<typeof createContentService>;
