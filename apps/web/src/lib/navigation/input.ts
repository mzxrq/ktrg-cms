import type { PublicRoute, PublicSpot } from "../api-content-types";
import type { MapScreenRoute } from "../map-screen";
import type { LinePoint } from "./geometry";
import type { GuidePoint } from "./guide";
import { buildModel, type NavModel, type NavStop } from "./session";

/**
 * The navigation model for one route from what GET /routes/{id} sends. The API only sends a line a person has
 * checked (線を確認した) and a position a person has checked (位置を確認した), so what is missing here is missing
 * on purpose: no line gives a straight-line-only model, and a place without a position is not a stop.
 */
export function modelFromRoute(route: Pick<PublicRoute, "line">, spots: readonly PublicSpot[]): NavModel {
  const line: LinePoint[] = route.line ? route.line.coordinates : [];
  const stops: NavStop[] = spots
    .filter((s) => s.stampable && s.position !== null)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((s) => ({ id: s.id, lat: s.position!.lat, lng: s.position!.lng, radiusM: s.radiusM, status: s.status }));
  return buildModel(line, stops);
}

/** The navigation model for a course as the map page has it (MapScreenRoute): its line and its stops with positions. */
export function modelFromMapRoute(route: Pick<MapScreenRoute, "line" | "stops" | "farDistanceM"> & Partial<Pick<MapScreenRoute, "points" | "rides">>, linePoints?: readonly LinePoint[] | null): NavModel {
  // The fetched line carries elevations; the page's own (sample) line does not.
  const line: readonly LinePoint[] = linePoints ?? (route.line ?? []).map((p): LinePoint => [p.lng, p.lat]);
  // Navigation heads for stamp places: a place with no stamp is on the map but is never its destination.
  const stops: NavStop[] = (route.stops ?? []).flatMap((s) => (!s.noStamp && s.stampAt ? [{ id: s.id, lat: s.stampAt.lat, lng: s.stampAt.lng, radiusM: s.stampAt.radiusM, status: s.stampSource?.status ?? s.status, ...(s.stampAt.offOrder ? { offOrder: true as const } : {}) }] : []));
  const points = (route.points ?? []).flatMap((p): GuidePoint[] => (p.guide ? [{ kind: p.guide, name: p.name, lat: p.position.lat, lng: p.position.lng }] : []));
  return buildModel(line, stops, route.farDistanceM ?? undefined, { points, rides: route.rides });
}
