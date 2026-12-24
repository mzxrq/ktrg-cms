import type { MapScreenRoute, MapScreenStop } from "./map-screen";
import { groupOf, placeGroups, type PlaceGroup } from "./places";

// What the map tab can show, as buttons along its top: the courses, the sutra mounds, and the groups of places
// (toilets, shops ...). Pure functions, so they are tested without a map.

export type MapLayer = "courses" | "mounds" | "side" | PlaceGroup;

/** The groups that get a button. "Other" (turns, viewpoints, dangers) has none and is always shown. */
export const pillGroups = ["rest", "shops", "vending", "transport"] as const satisfies readonly PlaceGroup[];

/** At first the map looks as it always did: the courses, and the places along a course once it is zoomed in. */
export const defaultLayers: ReadonlySet<MapLayer> = new Set<MapLayer>(["courses", ...pillGroups, "other"]);

/** The kinds of place an address may ask for (/map?group=, from the list of places); null when it asks for none. */
export const askedGroup = (value: string | undefined): PlaceGroup | "all" | null => (value === "all" ? "all" : (placeGroups.find((g) => g === value) ?? null));

/** What is on at first: only the kind of place that was asked for, beside the courses, or everything. */
export const firstLayers = (asked: PlaceGroup | "all" | null): ReadonlySet<MapLayer> => (asked && asked !== "all" ? new Set<MapLayer>(["courses", asked]) : defaultLayers);

/** Every sutra mound that has a position visitors may see, with the course it is on. */
export function moundStops(routes: readonly MapScreenRoute[]): { route: MapScreenRoute; stop: MapScreenStop }[] {
  return routes.flatMap((route) => (route.stops ?? []).filter((s) => s.kind === "mound").map((stop) => ({ route, stop })));
}

/** The buttons to offer: a layer with nothing to show is left out, so no button does nothing. */
export function offeredLayers(routes: readonly MapScreenRoute[]): Exclude<MapLayer, "courses" | "mounds">[] {
  const groups = new Set(routes.flatMap((r) => r.points.map((p) => groupOf(p.category))));
  const hasSide = routes.some((r) => r.sideLines?.length);
  // Side trips (寄り道) are off at first: some places are worth a mention without being a stop on the way.
  // No コース / 経塚 buttons (2026-12-04, user: nobody would use them): courses always show, the mounds-only view is gone.
  return [...(hasSide ? (["side"] as const) : []), ...pillGroups.filter((g) => groups.has(g))];
}
