import type { SpotStatus } from "./content";

/**
 * The spot whose status decides this place's stamp, as the server decides (stamp-store `usesStampFrom`): a 遥拝 place
 * always uses its waypoint, any other place only while it is closed (閉鎖時のスタンプ地点); an info place never stamps.
 */
export function stampStatusSource(spot: {
  id: string;
  status: SpotStatus;
  detached?: boolean;
  stampFrom?: { id: string; status?: SpotStatus };
}): { spotId: string; status: SpotStatus } {
  const from = spot.stampFrom;
  if (from?.status && spot.status !== "info" && (spot.detached === true || spot.status === "closed")) {
    return { spotId: from.id, status: from.status };
  }
  return { spotId: spot.id, status: spot.status };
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
