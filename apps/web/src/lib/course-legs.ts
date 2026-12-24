import type { RoutePoint } from "./content";
import { rideIndexes, type RideSpan } from "./elevation-profile";
import { cumulativeDistances, projectOnLine, STOP_MAX_OFF_LINE_M, type LinePoint } from "./navigation/geometry";
import { climbOf, minutesBetween, walkMinutes } from "./navigation/guide";
import type { WalkRow } from "./route-stops";

/** The way from one row of the walk to the next: what is walked, what is ridden, and what to watch for. */
export interface CourseLeg {
  /** Walked kilometres and minutes, rides left out; null when there is nothing to walk. */
  walk: { km: number; min: number; climbM: number } | null;
  rides: { mode: RideSpan["mode"]; minutes?: number }[];
  /** The junctions and dangers on it, in the order they are met. */
  notes: RoutePoint[];
}

/** A leg's minutes as shown: to the nearest five, never less than five. */
export const shownMinutes = (min: number) => Math.max(5, Math.round(min / 5) * 5);

/** A walk shorter than this beside a ride is the pier itself. */
const MIN_WALK_M = 50;

/** One leg per row, the way there from the row before it; null where the line cannot tell (the first row, a side trip). */
export function courseLegs(rows: readonly WalkRow[], line: readonly { lat: number; lng: number }[] | null, elevations: readonly (number | null)[] | null = null, rides: readonly RideSpan[] = [], guidance: readonly RoutePoint[] = []): (CourseLeg | null)[] {
  if (!line || line.length < 2) return rows.map(() => null);
  const points = line.map((p, i): LinePoint => (typeof elevations?.[i] === "number" ? [p.lng, p.lat, elevations[i]!] : [p.lng, p.lat]));
  const cum = cumulativeDistances(points);
  const minutes = walkMinutes(points, cum, rides);
  const spans = rideIndexes(line, rides).map((r) => ({ ...r, a: cum[r.i0]!, b: cum[r.i1]! }));
  let prev: number | null = null;
  return rows.map(({ atM }) => {
    const from = prev;
    if (atM !== null) prev = atM;
    if (from === null || atM === null || atM <= from) return null;
    // A ride belongs to the leg its middle is on: the stops at its ends may stand a little along the line from the piers.
    const ridden = spans.filter((s) => (s.a + s.b) / 2 > from && (s.a + s.b) / 2 <= atM);
    let walkedM = atM - from;
    let min = minutesBetween(cum, minutes, from, atM);
    for (const s of ridden) {
      const [a, b] = [Math.max(s.a, from), Math.min(s.b, atM)];
      walkedM -= b - a;
      min -= minutesBetween(cum, minutes, a, b);
    }
    const notes = guidance
      .flatMap((p) => {
        const hit = p.position && projectOnLine(points, cum, p.position, { fromM: from, toM: atM });
        return hit && hit.offM <= STOP_MAX_OFF_LINE_M && hit.alongM > from && hit.alongM < atM ? [{ p, m: hit.alongM }] : [];
      })
      .sort((x, y) => x.m - y.m)
      .map((x) => x.p);
    return {
      walk: ridden.length > 0 && walkedM < MIN_WALK_M ? null : { km: walkedM / 1000, min, climbM: climbOf(min, walkedM) },
      rides: ridden.map((r) => ({ mode: r.mode, minutes: r.minutes })),
      notes,
    };
  });
}
