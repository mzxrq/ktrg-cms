import type { PublicRallyDetail } from "./api-content-types";
import { distanceMeters } from "./places";
import { offersNoStamp } from "@/lib/spot-status";
import { stampStatusSource } from "@/lib/stamp-point";

export type RallyPlace = PublicRallyDetail["places"][number];

/** How far off the phone's own position may be and still count: the server refuses readings worse than this (stamp-service MAX_ACCURACY_M). */
const SLACK_M = 100;

/**
 * The stamp place of a rally nearest to a position, among those the visitor does not hold yet, that are not closed and
 * have a checked position. `near` says whether it is close enough to be worth asking the server (inside its radius, with
 * room for the phone's own error); the server still decides. Null when nothing is left to stamp.
 */
export function nearestToStamp(
  at: { lat: number; lng: number },
  places: readonly RallyPlace[],
  held: ReadonlySet<string>,
): { place: RallyPlace; distanceM: number; near: boolean } | null {
  let best: { place: RallyPlace; distanceM: number; radiusM: number } | null = null;
  for (const p of places) {
    // The status of the spot its stamp follows (a 遥拝 / closure waypoint), as on the stop's page: closed itself is not enough.
    const source = stampStatusSource({ id: p.id, status: p.status, detached: p.detached, stampFrom: p.stampFrom ?? undefined });
    if (held.has(p.id) || offersNoStamp(source.status) || p.lat === null || p.lng === null) continue;
    // A place worshipped from afar (遥拝) is stamped at its stamp point, not where its pin is, and within that point's range.
    const atPoint = !!p.stampPosition && p.detached === true;
    const distanceM = distanceMeters(at, atPoint ? p.stampPosition! : { lat: p.lat, lng: p.lng });
    const radiusM = atPoint ? (p.stampFrom?.radiusM ?? p.radiusM) : p.radiusM;
    if (!best || distanceM < best.distanceM) best = { place: p, distanceM, radiusM };
  }
  return best ? { place: best.place, distanceM: best.distanceM, near: best.distanceM <= best.radiusM + SLACK_M } : null;
}
