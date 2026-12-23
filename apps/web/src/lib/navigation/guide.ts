// What a course tells its walker, worked out once from the course line: which stop comes next (course order), what is worth
// announcing on the way, and how many minutes a stretch takes. Pure, like geometry.ts.

import { fillGaps, rideIndexes, smoothElevations, type RideSpan } from "../elevation-profile";
import { ASCENT_M_PER_HOUR, WALK_SPEED_KMH } from "../admin/walk-time";
import { nextTurn, passesNear, STOP_MAX_OFF_LINE_M, type LatLng, type LinePoint, type TurnKind } from "./geometry";

/** A waypoint that only guides the way (分岐, 危険), as the course editor saved it. */
export interface GuidePoint extends LatLng {
  kind: "turn" | "danger";
  name: string;
}

/** Something to announce: a sharp turn, a stretch of bends, a junction or a danger. Its side is for walking the course forwards. */
export interface Mark {
  fromM: number;
  /** The same as `fromM` except for a stretch of bends. */
  toM: number;
  kind: TurnKind | "winding" | "junction" | "danger";
  name?: string;
}

/** The next thing to announce, as the walker meets it. `atM` names it, so it is said once; a walking path's turns have none. */
export interface Ahead {
  kind: Mark["kind"];
  inM: number;
  atM?: number;
  name?: string;
}

/** Walking pace on the flat, 50 m a minute; the site's own rule (walk-time.ts), like the climb below. */
export const WALK_M_PER_MIN = (WALK_SPEED_KMH * 1000) / 60;
const CLIMB_M_PER_MIN = ASCENT_M_PER_HOUR / 60;

/** A bend on the course line is announced alone only from here (a square corner reads as about 80 on a drawn line): a trail
 *  bends all the time, with nothing to choose. */
const SHARP_DEG = 75;
/** Bends of at least this, one side then the other, no farther apart than WINDING_GAP_M: said once, as a stretch. */
const WINDING_DEG = 60;
const WINDING_GAP_M = 80;
/** A junction waypoint takes over a bend this near to it. */
const JUNCTION_NEAR_M = 40;
const STEP_M = 20;

const mirrored = (kind: Mark["kind"]) => (kind.endsWith("left") ? kind.replace("left", "right") : kind.replace("right", "left")) as Mark["kind"];

export function marksOf(line: readonly LinePoint[], cum: readonly number[], points: readonly GuidePoint[] = [], rides: readonly RideSpan[] = []): Mark[] {
  if (line.length < 3) return [];
  const end = cum[cum.length - 1]!;
  const ridden = rideIndexes(line.map(([lng, lat]) => ({ lng, lat })), rides).map((r) => [cum[r.i0]!, cum[r.i1]!] as const);
  const walked = (m: number) => !ridden.some(([a, b]) => m > a && m < b);

  const bends: { atM: number; deg: number; kind: TurnKind }[] = [];
  for (let s = 0; s < end; ) {
    const t = nextTurn(line, cum, s, end);
    if (!t) {
      s += 1000; // nextTurn looks this far ahead (TURN_SCAN_M)
      continue;
    }
    s += t.inM;
    if (walked(s)) bends.push({ atM: s, deg: t.deg, kind: t.kind });
    s += STEP_M;
  }

  // A line that passes a waypoint twice (a loop, there and back) is told about it both times.
  // Both sides of one corner are one place.
  const placed = points.flatMap((p) =>
    passesNear(line, cum, p)
      .filter((hit, i, all) => hit.offM <= STOP_MAX_OFF_LINE_M && walked(hit.alongM) && !(i > 0 && hit.alongM - all[i - 1]!.alongM <= 2 * JUNCTION_NEAR_M))
      .map((hit) => ({ ...p, atM: hit.alongM })),
  );
  const junctions = placed.filter((p) => p.kind === "turn");
  const free = bends.filter((b) => !junctions.some((j) => Math.abs(j.atM - b.atM) <= JUNCTION_NEAR_M));

  const marks: Mark[] = placed.map((p) => {
    const bend = p.kind === "turn" ? bends.find((b) => Math.abs(b.atM - p.atM) <= JUNCTION_NEAR_M) : undefined;
    return { fromM: p.atM, toM: p.atM, kind: p.kind === "danger" ? "danger" : (bend?.kind ?? "junction"), name: p.name };
  });
  const clear = free.filter((b) => Math.abs(b.deg) >= WINDING_DEG);
  for (let i = 0; i < clear.length; ) {
    let j = i;
    while (j + 1 < clear.length && clear[j + 1]!.atM - clear[j]!.atM <= WINDING_GAP_M && Math.sign(clear[j + 1]!.deg) !== Math.sign(clear[j]!.deg)) j++;
    if (j - i >= 2) {
      marks.push({ fromM: clear[i]!.atM, toM: clear[j]!.atM, kind: "winding" });
    } else {
      for (const b of clear.slice(i, j + 1)) if (Math.abs(b.deg) >= SHARP_DEG) marks.push({ fromM: b.atM, toM: b.atM, kind: b.kind });
    }
    i = j + 1;
  }
  return marks.sort((a, b) => a.fromM - b.fromM);
}

/** The first mark between the walker and the stop they head for, either way along the line. */
export function nextMark(marks: readonly Mark[], alongM: number, targetAlongM: number): Ahead | null {
  const dir = Math.sign(targetAlongM - alongM);
  let best: Ahead | null = null;
  for (const m of marks) {
    const atM = dir < 0 ? m.toM : m.fromM;
    const inM = dir * (atM - alongM);
    if (inM <= 0 || dir * (targetAlongM - atM) <= 0 || (best && best.inM <= inM)) continue;
    best = { kind: dir < 0 ? mirrored(m.kind) : m.kind, inM, atM, ...(m.name ? { name: m.name } : {}) };
  }
  return best;
}

/** Minutes from the start of the line to each of its points, and the same walked backwards (a climb is then a descent). */
export interface WalkMinutes {
  forth: number[];
  back: number[];
}

/** By the site's walking rule, with the climb; a ridden stretch takes the minutes the editor typed. */
export function walkMinutes(line: readonly LinePoint[], cum: readonly number[], rides: readonly RideSpan[] = []): WalkMinutes {
  const spans = rideIndexes(line.map(([lng, lat]) => ({ lng, lat })), rides).filter((r) => r.minutes !== undefined);
  const filled = fillGaps(line.map((p, i) => (spans.some((r) => i > r.i0 && i < r.i1) ? null : p[2])));
  const ele = filled && smoothElevations(cum, filled);
  const forth = [0];
  const back = [0];
  for (let i = 1; i < line.length; i++) {
    const m = cum[i]! - cum[i - 1]!;
    const ride = spans.find((r) => i > r.i0 && i <= r.i1);
    const up = ele && !ride ? ele[i]! - ele[i - 1]! : 0;
    const flat = ride ? (ride.minutes! * m) / (cum[ride.i1]! - cum[ride.i0]!) : m / WALK_M_PER_MIN;
    forth.push(forth[i - 1]! + flat + Math.max(0, up) / CLIMB_M_PER_MIN);
    back.push(back[i - 1]! + flat + Math.max(0, -up) / CLIMB_M_PER_MIN);
  }
  return { forth, back };
}

/** The climb inside a walked stretch's minutes, in metres. */
export const climbOf = (minutes: number, walkedM: number) => Math.max(0, minutes - walkedM / WALK_M_PER_MIN) * CLIMB_M_PER_MIN;

/** Minutes from one place on the line to another, in the direction walked. */
export function minutesBetween(cum: readonly number[], minutes: WalkMinutes | undefined, fromM: number, toM: number): number {
  if (!minutes || cum.length < 2) return Math.abs(toM - fromM) / WALK_M_PER_MIN;
  const list = toM >= fromM ? minutes.forth : minutes.back;
  const at = (m: number) => {
    let i = 0;
    while (i + 2 < cum.length && cum[i + 1]! < m) i++;
    const seg = cum[i + 1]! - cum[i]!;
    const t = seg === 0 ? 0 : Math.max(0, Math.min(1, (m - cum[i]!) / seg));
    return list[i]! + t * (list[i + 1]! - list[i]!);
  };
  return Math.abs(at(toM) - at(fromM));
}

export type Direction = 1 | -1;

interface OrderedStop {
  id: string;
  radiusM: number;
  offOrder?: true;
}

/** The stops' indices in walking order: as given, except that one stamped away from its place (offOrder) goes where it lies on the line. */
export function walkingOrder(stops: readonly OrderedStop[], alongM: readonly (number | null)[]): number[] {
  const order = stops.flatMap((s, i) => (s.offOrder ? [] : [i]));
  stops.forEach((s, i) => {
    if (!s.offOrder) return;
    const at = alongM[i] ?? null;
    const before = at === null ? -1 : order.findIndex((k) => (alongM[k] ?? -1) > at);
    order.splice(before < 0 ? order.length : before, 0, i);
  });
  return order;
}

/**
 * The next stop in course order for a walker at one of `places` along the line (more than one where the line passes the same
 * spot twice: the place with a stop left to reach soonest is taken). A stop that cannot be placed on the line keeps its turn in the order. With
 * nothing left ahead the direction turns round, so what was left behind is still headed for.
 */
export function nextInOrder(
  model: { stops: readonly OrderedStop[]; stopAlongM: readonly (number | null)[] },
  open: (i: number) => boolean,
  places: readonly number[],
  dir: Direction,
  slackM: number,
): { i: number; dir: Direction; alongM: number } | null {
  const order = walkingOrder(model.stops, model.stopAlongM);
  for (const way of [dir, -dir as Direction]) {
    const list = way === 1 ? order : [...order].reverse();
    let best: { at: number; alongM: number; gapM: number } | null = null;
    for (const alongM of places) {
      list.forEach((i, at) => {
        const stopM = model.stopAlongM[i] ?? null;
        if (stopM === null || !open(i)) return;
        const ahead = way * (stopM - alongM);
        if (ahead < -Math.max(slackM, model.stops[i]!.radiusM)) return;
        const gapM = Math.max(0, ahead);
        if (!best || gapM < best.gapM) best = { at, alongM, gapM };
      });
    }
    // Stops with no place on the line, just before the one found (or after the last one): their turn comes first.
    const found = best as { at: number; alongM: number } | null;
    let first = found ? found.at : list.length;
    while (first > 0 && (model.stopAlongM[list[first - 1]!] ?? null) === null) first--;
    const unplaced = list.slice(first, found ? found.at : list.length).find(open);
    if (unplaced !== undefined) return { i: unplaced, dir: way, alongM: found?.alongM ?? places[0]! };
    if (found) return { i: list[found.at]!, dir: way, alongM: found.alongM };
  }
  return null;
}
