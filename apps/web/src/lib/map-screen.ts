import type { WalkStyle } from "@/lib/walk-style";
import type { FlyStop } from "./fly-along";
import type { RideSpan } from "./elevation-profile";
import type { PhotoFocus } from "./photo-focus";
import type { AccessPoint } from "./access-points";
import type { SpotStatus } from "./content";
import type { Position } from "./map";
import type { PlaceCategory } from "./places";
import type { PointKind } from "./point-kinds";

// The pure parts of the home map (WBS 3.2.10): the area drawn for each course, and the heights the bottom sheet
// can rest at. No React and no map library, so they are unit-tested.

/**
 * Where a course is, as one outlined rectangle on the map (its centre and its size in metres, edges running
 * east-west and north-south, like the boxes on the official map). The CMS holds it per course; `verified` is
 * false for a rough placement (sample data), and the map then says so.
 */
import type { TechnicalLevel } from "./grading";
import type { StopRole } from "./route-stops";

export interface RouteArea extends Position {
  widthM: number;
  heightM: number;
  verified: boolean;
}

/** A photo for the top of a card, with the words a screen reader says for it. */
export interface MapPhoto {
  src: string;
  alt: string;
  /** Who took it / where it is from (may hold links), shown under the photo. */
  credit?: string | null;
  /** Where its middle is (a course photo the editor centred); null: the middle. */
  focus?: PhotoFocus | null;
}

/** One stamp place of a course, as a row in its list (with or without a position on the map). */
export interface MapScreenSpot {
  id: string;
  /** Its stamp number along the walk; null for a side trip and a place without a stamp. */
  order: number | null;
  name: string;
  nameLang: "ja" | "en";
  status: SpotStatus;
  /** null when signed out. */
  stamped: boolean | null;
  /** The spot's own page, with the locale. */
  href: string;
  photo: MapPhoto | null;
  /** How long from the place before; `mode` when that stretch is a ride, not a walk. */
  fromPrev?: { minutes: number; mode?: "ferry" | "bus" | "train" | "other" };
}

/** A stop on a course's detailed map, with what its bottom sheet shows. Sent to the browser, so plain data only. */
export interface MapScreenStop {
  id: string;
  /** 1, 2, 3 ... in walking order, stamp places only; null for a side trip and a place without a stamp. */
  order: number | null;
  name: string;
  nameLang: "ja" | "en";
  /** The spoken name of the marker, for example "3. 猿坂峠, stamped". */
  label: string;
  position: Position;
  /**
   * Where this place's stamp is pressed and how far around it counts, from the CMS. Set only for a stamp place; without it
   * navigation does not head there. `offOrder`: stamped away from its own place in the walk (遥拝).
   */
  stampAt?: { lat: number; lng: number; radiusM: number; offOrder?: true };
  /** The spot whose status decides its stamp and is polled for it (stampStatusSource): itself, or its 遥拝 / closure waypoint. */
  stampSource?: { spotId: string; status: SpotStatus };
  /** The other places one press here also stamps (遥拝 links), asked about before they are given. */
  alsoHere?: { nameJa: string; nameEn: string | null }[];
  /** What the place is; the map can show the sutra mounds on their own. */
  kind?: PointKind;
  /** An optional visit beside the way (寄り道): its pin has no number. */
  sideTrip?: boolean;
  /** A place where no stamp can be collected: a square pin, no stamp card in its sheet. */
  noStamp?: boolean;
  /** Where the walk starts and ends: the pin takes the Start (blue), Goal (orange) or both colours. */
  role?: StopRole;
  /** null when signed out. */
  stamped: boolean | null;
  status: SpotStatus;
  /** The spot's own page, with the locale. */
  href: string;
  description: string | null;
  /** The status note in both languages: StatusBanner picks one and marks an untranslated one. */
  statusNoteJa: string | null;
  statusNoteEn: string | null;
  /** ISO timestamp of the last status change. */
  statusUpdatedAt: string | null;
  photo: MapPhoto | null;
  /** The fly-along pauses here and for how long (lib/fly-along.ts flyStopOf); left out when it flies past. */
  fly?: FlyStop;
}

/** A route's navigation point (a toilet, a turn, a viewpoint ...) shown on the map once the course is open and zoomed in. */
export interface MapScreenPoint {
  id: string;
  /** A waypoint that guides the way (分岐, 危険): navigation announces it. */
  guide?: "turn" | "danger";
  /** The place picture group it is drawn with (see lib/places.ts). */
  category: PlaceCategory;
  /** The picture chosen for a directory place; null or left out draws its category's. */
  icon?: string | null;
  name: string;
  nameLang: "ja" | "en";
  position: Position;
  /** What its popup shows: a photo, a few words and the opening hours, when the place has them. */
  photo?: MapPhoto | null;
  description?: string | null;
  hours?: string | null;
  /** A place of the directory (it has its own page at /places/<id>); guide points along the course do not. */
  directory?: boolean;
}

/** One course as the home map needs it. Texts are already in the visitor's language. */
export interface MapScreenRoute {
  id: string;
  /** 1 to 19, from Tomogashima to Kamenose. */
  order: number;
  name: string;
  nameLang: "ja" | "en";
  /** The reading a person typed for the name (名前の読み), shown over it in the course list. */
  nameKana?: string | null;
  prefecture: "osaka" | "wakayama" | "nara" | null;
  municipality: string | null;
  distanceKm: number | null;
  elevationGainM: number | null;
  expectedTimeMin: number | null;
  /** How far from the course counts as far (metres); null = the app's default. */
  farDistanceM: number | null;
  /** How to get there (train, bus ...), both languages; a position is here only once a person checked it. */
  accessPoints: AccessPoint[];
  difficulty: string | null;
  physicalLevel: number | null;
  technicalLevel: TechnicalLevel | null;
  /** One way, loop or there and back; known once the course has stops on the map. */
  walkStyle?: WalkStyle | null;
  /** "soon" = no published spots yet. */
  status: "ready" | "soon";
  /** A test course only admins can see (they get a badge saying so). */
  adminOnly?: boolean;
  spotCount: number;
  /** null when signed out. */
  stampedCount: number | null;
  area: RouteArea | null;
  elevations: number[] | null;
  /** Stretches that are ridden (a ferry ...): the elevation chart leaves them out. */
  rides?: RideSpan[];
  /** The course page, with the locale. */
  href: string;
  description: string | null;
  /** The story of the course, and how to get there; read by scrolling down in the course's sheet. */
  history: string | null;
  access: string | null;
  /** Where the words come from (出典), in the visitor's language; may hold links. */
  source?: string | null;
  photo: MapPhoto | null;
  /** The course's photo and the photos of its places, for the gallery (the course's own first). */
  gallery: MapPhoto[];
  /** The course's navigation points that have a position. */
  points: MapScreenPoint[];
  /** Every stamp place of the course, in walking order (the detailed map below needs positions; this does not). */
  spots: MapScreenSpot[];
  /** The detailed map: only courses that have positions for their stops. */
  stops: MapScreenStop[] | null;
  /** The path. Not sent with the page (it is the heaviest part): the map fetches it when the course is chosen, see `hasLine`. */
  line: Position[] | null;
  /** The course has a path to fetch. */
  hasLine: boolean;
  /** Side trips (寄り道): short stretches out to stop-by places, sent with the page (they are small). */
  sideLines?: Position[][];
  /** Some position on this course is a rough draft, not a verified one. */
  draft: boolean;
}

const EARTH_RADIUS_M = 6_371_008.8;

/** How far, in degrees, half of the area's height and width reach from its centre. */
function halfSpan(area: RouteArea): { dLat: number; dLng: number } {
  const lat = (area.lat * Math.PI) / 180;
  return {
    dLat: ((area.heightM / 2 / EARTH_RADIUS_M) * 180) / Math.PI,
    dLng: ((area.widthM / 2 / (EARTH_RADIUS_M * Math.cos(lat))) * 180) / Math.PI,
  };
}

/** A course navigation can head for: it has a stamp place with somewhere to stamp it. One rule for ナビ開始 everywhere. */
export function canNavigate(route: Pick<MapScreenRoute, "stops">): boolean {
  return route.stops?.some((s) => !s.noStamp && s.stampAt) ?? false;
}

/** The corners of an area, as a closed ring (the first point is repeated at the end). */
export function rectangleRing(area: RouteArea): Position[] {
  const { dLat, dLng } = halfSpan(area);
  const [s, n, w, e] = [area.lat - dLat, area.lat + dLat, area.lng - dLng, area.lng + dLng];
  return [
    { lat: s, lng: w },
    { lat: s, lng: e },
    { lat: n, lng: e },
    { lat: n, lng: w },
    { lat: s, lng: w },
  ];
}

/** The target place's stamp area while navigating: its saved radius, and whether the visitor is in it. */
export interface Fence {
  lat: number;
  lng: number;
  radiusM: number;
  inside: boolean;
}

/** A circle of `radiusM` metres as a closed ring: MapLibre's circle layer is sized in pixels, so it cannot show metres. */
export function circleRing(center: Position, radiusM: number, steps = 64): Position[] {
  const { dLat, dLng } = halfSpan({ lat: center.lat, lng: center.lng, widthM: radiusM * 2, heightM: radiusM * 2, verified: true });
  const ring = Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * 2 * Math.PI;
    return { lat: center.lat + dLat * Math.cos(a), lng: center.lng + dLng * Math.sin(a) };
  });
  return [...ring, ring[0]!];
}

/** None without a target, or far from the course (the screen then offers transport, not a stamp). */
export function fenceOf(
  stops: readonly { id: string; lat: number; lng: number; radiusM: number }[],
  state: { targetId: string | null; inRadius: boolean; far: boolean } | null,
): Fence | null {
  if (!state || state.far) return null;
  const stop = stops.find((s) => s.id === state.targetId);
  return stop ? { lat: stop.lat, lng: stop.lng, radiusM: stop.radiusM, inside: state.inRadius } : null;
}

export function fenceData(fence: Fence | null) {
  return {
    type: "FeatureCollection" as const,
    features: fence
      ? [
          {
            type: "Feature" as const,
            properties: { inside: fence.inside },
            geometry: { type: "Polygon" as const, coordinates: [circleRing(fence, fence.radiusM).map((p): [number, number] => [p.lng, p.lat])] },
          },
        ]
      : [],
  };
}

/** The open course's stamp areas while browsing, each once. The navigation target is left to its own, stronger circle. */
export function stampAreas(stops: readonly Pick<MapScreenStop, "noStamp" | "stampAt" | "status" | "stampSource" | "stamped">[], fence: Fence | null) {
  const target = fence && `${fence.lat},${fence.lng}`;
  const areas = new Map<string, { at: NonNullable<MapScreenStop["stampAt"]>; stamped: boolean }>();
  for (const { noStamp, stampAt, stampSource, status: own, stamped } of stops) {
    const status = stampSource?.status ?? own; // a closed place stamped at its waypoint keeps the waypoint's circle
    if (noStamp || !stampAt || status === "closed" || status === "info") continue;
    const key = `${stampAt.lat},${stampAt.lng}`;
    // A shared point is done only when every place on it is.
    if (key !== target) areas.set(key, { at: stampAt, stamped: stamped === true && (areas.get(key)?.stamped ?? true) });
  }
  return {
    type: "FeatureCollection" as const,
    features: [...areas.values()].flatMap(({ at, stamped }) => fenceData({ ...at, inside: false }).features.map((f) => ({ ...f, properties: { ...f.properties, stamped } }))),
  };
}

/** Is this point inside the area? */
export function areaContains(area: RouteArea, point: Position): boolean {
  const { dLat, dLng } = halfSpan(area);
  return Math.abs(point.lat - area.lat) <= dLat && Math.abs(point.lng - area.lng) <= dLng;
}

/**
 * The course whose area is under the middle of the map, once the map is zoomed in far enough to be "inside" it.
 * That course is shown on its own (the others fold away, and its stops appear) without anyone choosing it. Where
 * two areas overlap, the one whose centre is nearer wins, so the courses are shown one at a time.
 */
export function revealedRouteId(routes: readonly MapScreenRoute[], center: Position, zoom: number, minZoom: number): string | null {
  if (zoom < minZoom) return null;
  let best: MapScreenRoute | null = null;
  let bestDistance = Infinity;
  for (const r of routes) {
    if (!r.area || !areaContains(r.area, center)) continue;
    const d = Math.hypot(r.area.lat - center.lat, r.area.lng - center.lng);
    if (d < bestDistance) {
      best = r;
      bestDistance = d;
    }
  }
  return best?.id ?? null;
}

export interface AreaCollection {
  type: "FeatureCollection";
  features: {
    type: "Feature";
    properties: { id: string; order: number; selected: boolean; /** Not open yet (準備中): drawn lighter and dashed. */ soon: boolean };
    geometry: { type: "Polygon"; coordinates: [number, number][][] };
  }[];
}

/** The areas to draw. With a course chosen only its own area is drawn: the others fold away. */
export function areaCollection(routes: readonly MapScreenRoute[], selectedId: string | null): AreaCollection {
  const shown = routes.filter((r) => r.area !== null && (selectedId === null || r.id === selectedId));
  return {
    type: "FeatureCollection",
    features: shown.map((r) => ({
      type: "Feature",
      properties: { id: r.id, order: r.order, selected: r.id === selectedId, soon: r.status === "soon" },
      geometry: { type: "Polygon", coordinates: [rectangleRing(r.area as RouteArea).map((p): [number, number] => [p.lng, p.lat])] },
    })),
  };
}

/** The points that frame a chosen course: its stops and path when it has them, else its area's edge. */
export function framePoints(route: MapScreenRoute): Position[] {
  const detail = [...(route.stops?.map((s) => s.position) ?? []), ...(route.line ?? [])];
  if (detail.length > 0) return detail;
  return route.area ? rectangleRing(route.area) : [];
}

// ---- Names beside the pins ----------------------------------------------------------------------------------------

/** How far apart course dots are kept, in px: the 36 px disc and a small gap. More would push crowded dots out of trail order. */
export const COURSE_DOT_PX = 40;
const LABEL_MAX_WIDTH = 120; // 7.5rem, .map-dot-name

/** About how big a sideways name's label comes out. An estimate: it only has to keep names from covering each other. */
export function estimateLabel(name: string): { w: number; h: number } {
  const width = [...name].reduce((sum, ch) => sum + (ch.charCodeAt(0) > 0x2e80 ? 14 : 8), 0); // Japanese is wider than Latin
  const w = Math.min(LABEL_MAX_WIDTH, width + 13);
  const lines = Math.max(1, Math.ceil(width / (LABEL_MAX_WIDTH - 13)));
  return { w, h: lines * 18 + 10 };
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export type NameSide = "right" | "left" | "below" | "above";

/**
 * Which course dots may show their name, and on which side. `x` and `y` are the dot's centre on screen. Every course keeps
 * its dot; a name takes the first side that clears all the dots and the names already placed, taking them in the order
 * given (lowest course number first), so two names never print over each other. The trail runs from dot to dot, so the
 * right side is often taken by the next course. A side that runs out of `area` (the part of the map in view) is not free.
 * No free side: no name.
 */
export function namesThatFit(pins: readonly { id: string; x: number; y: number; name: string }[], area?: { left: number; top: number; right: number; bottom: number }): Map<string, NameSide> {
  const half = COURSE_DOT_PX / 2;
  const heads: Box[] = pins.map((p) => ({ x: p.x - half, y: p.y - half, w: COURSE_DOT_PX, h: COURSE_DOT_PX }));
  const placed: Box[] = [];
  const shown = new Map<string, NameSide>();
  pins.forEach((p, i) => {
    const { w, h } = estimateLabel(p.name);
    const others = heads.filter((_, j) => j !== i);
    const sides: [NameSide, Box][] = [
      ["right", { x: p.x + half, y: p.y - h / 2, w, h }],
      ["left", { x: p.x - half - w, y: p.y - h / 2, w, h }],
      ["below", { x: p.x - w / 2, y: p.y + half, w, h }],
      ["above", { x: p.x - w / 2, y: p.y - half - h, w, h }],
    ];
    const inView = (box: Box) => !area || (box.x >= area.left && box.y >= area.top && box.x + box.w <= area.right && box.y + box.h <= area.bottom);
    const free = sides.find(([, box]) => inView(box) && ![...others, ...placed].some((o) => overlaps(box, o)));
    if (!free) return;
    placed.push(free[1]);
    shown.set(p.id, free[0]);
  });
  return shown;
}

// ---- Pins that are too close ---------------------------------------------------------------------------------------
// Pins are never merged into a group (2026-11-11): each course, stop, place and mound keeps its own button. Course dots
// that touch are only pushed apart (`spreadLabels`).

export type CourseDotState = "plain" | "done" | "soon";

/** How a course's dot looks. Signed out, stamps are not known, so no course is shown as finished. */
export function courseDotState(route: Pick<MapScreenRoute, "status" | "stampedCount" | "spotCount">): CourseDotState {
  if (route.status === "soon") return "soon";
  return route.stampedCount !== null && route.spotCount > 0 && route.stampedCount >= route.spotCount ? "done" : "plain";
}

export interface LabelBox {
  id: string;
  /** The centre of the box on screen, in px. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Moves labels and dots apart so none covers another, and keeps each inside `area` (the part of the map that is
 * visible: clear of the buttons at the top and the sheet at the bottom). Each box moves as little as it can; the
 * order of the input decides which way a tie is broken, so the same input always gives the same result. A box too big
 * for the area is pinned to its top-left corner.
 */
export function spreadLabels(boxes: readonly LabelBox[], area: { left: number; top: number; right: number; bottom: number }): LabelBox[] {
  const out = boxes.map((b) => ({ ...b }));
  const clamp = (b: LabelBox) => {
    const minX = area.left + b.w / 2;
    const maxX = Math.max(minX, area.right - b.w / 2);
    const minY = area.top + b.h / 2;
    const maxY = Math.max(minY, area.bottom - b.h / 2);
    b.x = Math.min(maxX, Math.max(minX, b.x));
    b.y = Math.min(maxY, Math.max(minY, b.y));
  };
  out.forEach(clamp);
  for (let round = 0; round < 120; round++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i]!;
        const b = out[j]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const overlapX = (a.w + b.w) / 2 - Math.abs(dx);
        const overlapY = (a.h + b.h) / 2 - Math.abs(dy);
        if (overlapX <= 0.5 || overlapY <= 0.5) continue;
        moved = true;
        if (overlapX < overlapY) {
          const step = (overlapX / 2 + 0.5) * (dx === 0 ? (i % 2 === 0 ? -1 : 1) : Math.sign(dx));
          a.x -= step;
          b.x += step;
        } else {
          const step = (overlapY / 2 + 0.5) * (dy === 0 ? (i % 2 === 0 ? -1 : 1) : Math.sign(dy));
          a.y -= step;
          b.y += step;
        }
      }
    }
    out.forEach(clamp);
    if (!moved) break;
  }
  return out;
}

// ---- The bottom sheet ----------------------------------------------------------------------------------------

/** "hidden": pulled all the way down, so only the map shows (a button brings the sheet back). */
export type SheetSnap = "hidden" | "peek" | "half" | "full";
export const sheetSnaps: readonly SheetSnap[] = ["hidden", "peek", "half", "full"];

/** How tall each resting place is, as a share of the room above the tab bar. The top one covers the whole page. */
export const SNAP_FRACTION: Record<SheetSnap, number> = { hidden: 0, peek: 0.3, half: 0.56, full: 1 };

export function sheetHeightPx(snap: SheetSnap, available: number): number {
  return Math.round(SNAP_FRACTION[snap] * available);
}

/**
 * Where a drag ends. `heightPx` is where the finger let go; `velocity` is how fast it was moving, in px per
 * second, positive when the sheet was being pulled up. A quick flick goes one step in its direction; a slow drag
 * goes to the nearest resting place.
 */
export function snapAfterDrag(heightPx: number, velocity: number, available: number, from: SheetSnap): SheetSnap {
  const FLICK = 600;
  const index = sheetSnaps.indexOf(from);
  if (Math.abs(velocity) >= FLICK) {
    const step = velocity > 0 ? 1 : -1;
    return sheetSnaps[Math.min(sheetSnaps.length - 1, Math.max(0, index + step))] as SheetSnap;
  }
  let best: SheetSnap = "peek";
  let bestDistance = Infinity;
  for (const snap of sheetSnaps) {
    const d = Math.abs(sheetHeightPx(snap, available) - heightPx);
    if (d < bestDistance) {
      best = snap;
      bestDistance = d;
    }
  }
  return best;
}

/** The next resting place when the handle is tapped: up, and from the top back to half, so a tap never drops it low (peek and hidden are pulls). */
export function nextSnap(snap: SheetSnap): SheetSnap {
  return snap === "half" ? "full" : "half";
}
