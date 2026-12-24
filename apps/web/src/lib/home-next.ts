import type { RouteDetail, SpotListItem } from "./content";
import { courseLegs, type CourseLeg } from "./course-legs";
import { journeyOf, trailStops, walkRows, type TrailStop } from "./route-stops";
import { offersNoStamp } from "./spot-status";

/** The next place to walk to on a course under way, and the way there from the stop before it (null where the line cannot tell). */
export interface NextStop {
  spot: SpotListItem;
  walk: CourseLeg["walk"];
}

/** Where a course begins, its stamp places in walking order (a side trip has no number), and its next place in course order once a stamp is held (the goal a walk would take, navigation-v2). */
export function courseAhead(route: RouteDetail): { start: TrailStop | undefined; slots: { spot: SpotListItem; number: number | null }[]; next: NextStop | null } {
  const trail = trailStops(route);
  const journey = journeyOf(trail, route.walkStyle ?? null);
  const start = journey?.start;
  const slots = trail.flatMap((s) => (s.type === "stamp" ? [{ spot: s.spot, number: s.number }] : []));
  const spot = slots.some((s) => s.spot.stamped) ? slots.find((s) => s.number !== null && !s.spot.stamped && !offersNoStamp(s.spot.status))?.spot : undefined;
  if (!spot) return { start, slots, next: null };
  const rows = walkRows(trail, journey, route.line);
  const at = rows.findIndex((r) => r.stop.type === "stamp" && r.stop.spot.id === spot.id);
  return { start, slots, next: { spot, walk: courseLegs(rows, route.line, route.lineElevations, route.lineRides)[at]?.walk ?? null } };
}

// shortcut: an open side trip left unstamped still counts as done (there is none today), offer it here when one opens.
/** The course to go on with: the first one under way with a stamp still to collect, else the first with any. A closed place is not waited for, so a course with only those left is done for now. */
export function courseToContinue(routes: readonly RouteDetail[]): RouteDetail | undefined {
  const left = [...routes]
    .sort((a, b) => a.order - b.order)
    .map((route) => ({ route, slots: courseAhead(route).slots }))
    .filter(({ slots }) => slots.some((s) => s.number !== null && !s.spot.stamped && !offersNoStamp(s.spot.status)));
  return (left.find(({ slots }) => slots.some((s) => s.spot.stamped)) ?? left[0])?.route;
}
