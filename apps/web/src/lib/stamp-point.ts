import type { SpotStatus } from "./content";

/**
 * The spot whose status decides this place's stamp, as the server decides (stamp-store `usesStampFrom`, `alsoOwn`): an open
 * 遥拝 place with a position is stamped at itself too, so its own status decides (2026-12-03, user); a closed one, or one
 * without a position, uses its waypoint; any other place uses it only while closed (閉鎖時のスタンプ地点); info never stamps.
 */
export function stampStatusSource(spot: {
  id: string;
  status: SpotStatus;
  detached?: boolean;
  position?: unknown;
  stampFrom?: { id: string; status?: SpotStatus };
}): { spotId: string; status: SpotStatus } {
  const from = spot.stampFrom;
  const own = { spotId: spot.id, status: spot.status };
  if (!from?.status || spot.status === "info") return own;
  if (spot.detached === true) return spot.status !== "closed" && spot.position ? own : { spotId: from.id, status: from.status };
  return spot.status === "closed" ? { spotId: from.id, status: from.status } : own;
}

/**
 * The other spot a place's stamp can be collected at, for the line under its name: `also` when the place itself gives it too
 * (an open 遥拝 place with a position), otherwise only there (closed, or on the trail and closed). Null when the place offers
 * no stamp, the link is not in use, or that spot gives no stamp now (closed itself).
 */
export function stampElsewhereOf(spot: {
  status?: SpotStatus;
  stampable?: boolean;
  detached?: boolean;
  position?: unknown;
  stampFrom?: { nameJa: string; nameEn: string | null; status?: SpotStatus };
}): { nameJa: string; nameEn: string | null; also: boolean } | null {
  const from = spot.stampFrom;
  const status = spot.status ?? "open";
  if (!from || spot.stampable === false || status === "info" || from.status === "closed") return null;
  const closed = status === "closed";
  if (spot.detached !== true && !closed) return null;
  return { nameJa: from.nameJa, nameEn: from.nameEn, also: spot.detached === true && !closed && !!spot.position };
}

/**
 * Where a place's stamp is pressed and how far around it counts, from what the CMS saved: a 遥拝 place at its waypoint
 * (stamp-store `usesStampFrom`), any other at its own position. Null without a position or a saved radius: nothing is
 * made up. A waypoint still in draft sends no `stampFrom`, so the place's own is used (the server then refuses).
 */
export function stampAtOf(spot: {
  position: { lat: number; lng: number } | null;
  radiusM?: number;
  detached?: boolean;
  stampFrom?: { position?: { lat: number; lng: number }; radiusM?: number };
}): { lat: number; lng: number; radiusM: number; offOrder?: true } | null {
  const from = spot.detached === true ? spot.stampFrom : undefined;
  const at = from ? from.position : spot.position;
  const radiusM = from ? from.radiusM : spot.radiusM;
  return at && radiusM !== undefined ? { lat: at.lat, lng: at.lng, radiusM, ...(from ? { offOrder: true as const } : {}) } : null;
}

/**
 * The places one press at this spot also stamps, as the server links them (stamp-store `usesStampFrom`): those that name it as
 * their waypoint, 遥拝 always and any other only while closed; never an info place. For the "get these too?" question.
 */
export function stampedAtOf<T extends { stampFrom?: { id: string }; status?: SpotStatus; detached?: boolean }>(spotId: string, places: readonly T[]): T[] {
  return places.filter((p) => p.stampFrom?.id === spotId && p.status !== "info" && (p.detached === true || p.status === "closed"));
}
