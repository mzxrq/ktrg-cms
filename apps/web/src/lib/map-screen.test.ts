import { describe, expect, test } from "bun:test";
import { canNavigate, courseDotState, COURSE_DOT_PX, areaCollection, areaContains, circleRing, estimateLabel, fenceData, fenceOf, framePoints, namesThatFit, nextSnap, rectangleRing, revealedRouteId, sheetHeightPx, snapAfterDrag, spreadLabels, stampAreas, type LabelBox, type MapScreenRoute } from "./map-screen";
import { distanceMeters } from "./places";
import { distanceM } from "./navigation/geometry";

const route = (id: string, order: number, over: Partial<MapScreenRoute> = {}): MapScreenRoute => ({
  id,
  order,
  name: `route ${order}`,
  nameLang: "ja",
  prefecture: null,
  municipality: null,
  distanceKm: null,
  elevationGainM: null,
  expectedTimeMin: null,
  farDistanceM: null,
  accessPoints: [],
  difficulty: null,
  physicalLevel: null,
  technicalLevel: null,
  status: "ready",
  spotCount: 0,
  stampedCount: null,
  area: { lat: 34.4, lng: 135.5, widthM: 8000, heightM: 5000, verified: false },
  elevations: null,
  description: null,
  history: null,
  access: null,
  gallery: [],
  points: [],
  photo: null,
  spots: [],
  href: `/routes/${id}`,
  stops: null,
  line: null,
  hasLine: false,
  draft: false,
  ...over,
});

describe("rectangleRing", () => {
  const area = { lat: 34.4, lng: 135.5, widthM: 8000, heightM: 5000, verified: false };

  test("is a closed box with the size asked for", () => {
    const ring = rectangleRing(area);
    expect(ring).toHaveLength(5);
    expect(ring[0]).toEqual(ring[4]!);
    const [sw, se, ne] = [ring[0]!, ring[1]!, ring[2]!];
    expect(Math.abs(distanceMeters(sw, se) - 8000)).toBeLessThan(30);
    expect(Math.abs(distanceMeters(se, ne) - 5000)).toBeLessThan(30);
  });

  test("contains its centre and not a point beyond its edge", () => {
    expect(areaContains(area, { lat: 34.4, lng: 135.5 })).toBe(true);
    expect(areaContains(area, { lat: 34.4, lng: 135.58 })).toBe(false);
    expect(areaContains(area, { lat: 34.46, lng: 135.5 })).toBe(false);
  });
});

describe("revealedRouteId", () => {
  const stop = { id: "s", order: 1, name: "s", nameLang: "ja" as const, label: "1", position: { lat: 34.4, lng: 135.5 }, stamped: null, status: "open" as const, href: "/", description: null, statusNoteJa: null, statusNoteEn: null, statusUpdatedAt: null, photo: null };
  const withStops = (id: string, order: number, lat: number) => route(id, order, { area: { lat, lng: 135.5, widthM: 8000, heightM: 8000, verified: false }, stops: [stop] });
  const routes = [withStops("a", 1, 34.4), withStops("b", 2, 34.43), route("c", 3)];

  test("nothing opens while the map is zoomed out", () => {
    expect(revealedRouteId(routes, { lat: 34.4, lng: 135.5 }, 9, 11)).toBeNull();
  });

  test("zoomed in over a course with stops, that course opens", () => {
    expect(revealedRouteId(routes, { lat: 34.39, lng: 135.5 }, 12, 11)).toBe("a");
  });

  test("where two overlap, the nearer centre wins", () => {
    expect(revealedRouteId(routes, { lat: 34.425, lng: 135.5 }, 12, 11)).toBe("b");
  });

  test("a course with an area but no stops is shown on its own too", () => {
    expect(revealedRouteId([route("c", 3)], { lat: 34.4, lng: 135.5 }, 13, 11)).toBe("c");
  });

  test("empty ground, and a course with no area, never open", () => {
    expect(revealedRouteId(routes, { lat: 35.5, lng: 135.5 }, 13, 11)).toBeNull();
    expect(revealedRouteId([route("d", 4, { area: null })], { lat: 34.4, lng: 135.5 }, 13, 11)).toBeNull();
  });
});

describe("areaCollection", () => {
  const routes = [route("a", 1), route("b", 2), route("c", 3, { area: null })];

  test("overview: every course that has an area", () => {
    const fc = areaCollection(routes, null);
    expect(fc.features.map((f) => f.properties.id)).toEqual(["a", "b"]);
    expect(fc.features.every((f) => !f.properties.selected)).toBe(true);
  });

  test("a chosen course: only its own area stays, the others fold away", () => {
    const fc = areaCollection(routes, "b");
    expect(fc.features.map((f) => f.properties)).toEqual([{ id: "b", order: 2, selected: true, soon: false }]);
  });

  test("a course that is not open yet (準備中) is drawn too, marked soon, so the map looks like the course is there", () => {
    const fc = areaCollection([route("a", 1), route("s", 2, { status: "soon" })], null);
    expect(fc.features.map((f) => [f.properties.id, f.properties.soon])).toEqual([["a", false], ["s", true]]);
  });

  test("a chosen course without an area draws nothing", () => {
    expect(areaCollection(routes, "c").features).toHaveLength(0);
  });
});

describe("framePoints", () => {
  test("uses the stops and the path when there are some", () => {
    const r = route("a", 1, {
      stops: [{ id: "s", order: 1, name: "s", nameLang: "ja", label: "1", position: { lat: 1, lng: 2 }, stamped: null, status: "open", href: "/", description: null, statusNoteJa: null, statusNoteEn: null, statusUpdatedAt: null, photo: null }],
      line: [{ lat: 3, lng: 4 }],
    });
    expect(framePoints(r)).toEqual([{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }]);
  });

  test("falls back to the area, and to nothing", () => {
    expect(framePoints(route("a", 1)).length).toBeGreaterThan(3);
    expect(framePoints(route("a", 1, { area: null }))).toEqual([]);
  });
});

describe("names beside the pins", () => {
  test("a long name takes more lines than a short one", () => {
    expect(estimateLabel("From Shino-toge Pass to Nakatsugawa and Kokawa-dera Temple").h).toBeGreaterThan(estimateLabel("Mount Kongo").h);
    expect(estimateLabel("Mount Kongo").w).toBeLessThanOrEqual(120);
  });

  test("a name with room is shown", () => {
    expect([...namesThatFit([{ id: "a", x: 200, y: 300, name: "Mount Kongo" }]).keys()]).toEqual(["a"]);
  });

  test("pins far apart all keep their names", () => {
    const pins = [
      { id: "a", x: 100, y: 300, name: "Mount Kongo" },
      { id: "b", x: 400, y: 300, name: "Mount Nijo" },
    ];
    expect(namesThatFit(pins).size).toBe(2);
  });

  test("a name goes to the right, or to the next free side when a neighbour is there", () => {
    const name = "Mount Kongo";
    expect(namesThatFit([{ id: "a", x: 100, y: 300, name }]).get("a")).toBe("right");
    const pair = [{ id: "a", x: 100, y: 300, name }, { id: "b", x: 150, y: 300, name: "x" }];
    expect(namesThatFit(pair).get("a")).toBe("left");
  });

  test("a dot with no free side shows only its number", () => {
    const name = "Mount Kongo";
    const around = [[150, 300], [50, 300], [100, 345], [100, 255]].map(([x, y], i) => ({ id: `${i}`, x: x as number, y: y as number, name: "x" }));
    expect(namesThatFit([{ id: "a", x: 100, y: 300, name }, ...around]).has("a")).toBe(false);
  });

  test("a name is not placed where the panel or the screen edge would cut it", () => {
    const area = { left: 80, top: 0, right: 400, bottom: 600 };
    const dot = { id: "a", name: "Mount Kongo", y: 300 };
    expect(namesThatFit([{ ...dot, x: 380 }], area).get("a")).toBe("left");
    expect(namesThatFit([{ ...dot, x: 100 }], area).get("a")).toBe("right");
  });

  test("the earlier course keeps its side when two names want the same room", () => {
    const pins = [
      { id: "a", x: 100, y: 300, name: "From Mt. Kabuto across Kyoshi-toge" },
      { id: "b", x: 100, y: 330, name: "From Nagaredani to Iwawaki-ji Temple" },
    ];
    const sides = namesThatFit(pins);
    expect(sides.get("a")).toBe("right");
    expect(sides.get("b")).not.toBe("right");
  });
});

describe("the bottom sheet", () => {
  const room = 600;

  test("heights grow from peek to full", () => {
    expect(sheetHeightPx("peek", room)).toBeLessThan(sheetHeightPx("half", room));
    expect(sheetHeightPx("half", room)).toBeLessThan(sheetHeightPx("full", room));
    expect(sheetHeightPx("full", room)).toBe(room); // the top resting place covers the whole page
  });

  test("a course dot is finished only when every stamp is held", () => {
    const route = { status: "ready" as const, stampedCount: 3, spotCount: 3 };
    expect(courseDotState(route)).toBe("done");
    expect(courseDotState({ ...route, stampedCount: 2 })).toBe("plain");
    expect(courseDotState({ ...route, stampedCount: null })).toBe("plain"); // signed out
    expect(courseDotState({ ...route, stampedCount: 0, spotCount: 0 })).toBe("plain"); // nothing to stamp yet
    expect(courseDotState({ ...route, status: "soon" })).toBe("soon");
  });

  test("19 dots on nearly the same spot all end up apart, and dots already apart stay put", () => {
    const far = { left: -1e5, top: -1e5, right: 1e5, bottom: 1e5 };
    const boxes = Array.from({ length: 19 }, (_, i) => ({ id: `${i}`, x: 200 + i * 3, y: 200 + (i % 3) * 2, w: COURSE_DOT_PX, h: COURSE_DOT_PX }));
    const out = spreadLabels(boxes, far);
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const [a, b] = [out[i]!, out[j]!];
        expect(Math.abs(a.x - b.x) >= COURSE_DOT_PX - 1 || Math.abs(a.y - b.y) >= COURSE_DOT_PX - 1).toBe(true);
      }
    }
    const apart = [{ id: "a", x: 0, y: 0, w: COURSE_DOT_PX, h: COURSE_DOT_PX }, { id: "b", x: 500, y: 900, w: COURSE_DOT_PX, h: COURSE_DOT_PX }];
    expect(spreadLabels(apart, far)).toEqual(apart);
  });

  test("Japanese names are estimated wider than Latin ones of the same length", () => {
    expect(estimateLabel("葛城山").w).toBeGreaterThan(estimateLabel("abc").w);
  });

  test("group labels are pushed apart and kept inside the visible area", () => {
    const area = { left: 0, top: 0, right: 400, bottom: 600 };
    const touching = [
      { id: "a", x: 200, y: 200, w: 176, h: 100 },
      { id: "b", x: 210, y: 220, w: 176, h: 100 },
    ];
    const [a, b] = spreadLabels(touching, area) as [LabelBox, LabelBox];
    const apart = Math.abs(a.x - b.x) >= (a.w + b.w) / 2 - 1 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2 - 1;
    expect(apart).toBe(true);
    // Far outside the area: pulled back in.
    const [c] = spreadLabels([{ id: "c", x: -500, y: 9000, w: 176, h: 100 }], area) as [LabelBox];
    expect(c.x).toBe(88);
    expect(c.y).toBe(550);
    // Too big for the area: pinned to the top-left corner, not thrown off screen.
    const [d] = spreadLabels([{ id: "d", x: 100, y: 100, w: 176, h: 900 }], area) as [LabelBox];
    expect(d.y - 450).toBe(0);
  });

  test("a slow drag settles at the nearest resting place", () => {
    expect(snapAfterDrag(sheetHeightPx("half", room) + 20, 0, room, "peek")).toBe("half");
    expect(snapAfterDrag(sheetHeightPx("peek", room) + 10, 100, room, "half")).toBe("peek");
    expect(snapAfterDrag(room, 0, room, "half")).toBe("full");
    expect(snapAfterDrag(20, 0, room, "peek")).toBe("hidden"); // pulled down to the bottom
    expect(sheetHeightPx("hidden", room)).toBe(0);
  });

  test("a quick flick goes one step in its direction, never past the ends", () => {
    expect(snapAfterDrag(300, 900, room, "peek")).toBe("half");
    expect(snapAfterDrag(300, 900, room, "half")).toBe("full");
    expect(snapAfterDrag(300, 900, room, "full")).toBe("full");
    expect(snapAfterDrag(300, -900, room, "half")).toBe("peek");
    expect(snapAfterDrag(300, -900, room, "peek")).toBe("hidden"); // a flick down from the lowest one hides the sheet
    expect(snapAfterDrag(0, -900, room, "hidden")).toBe("hidden");
  });

  test("tapping the handle goes up, and back down after the top", () => {
    expect(nextSnap("peek")).toBe("half");
    expect(nextSnap("hidden")).toBe("half");
    expect(nextSnap("half")).toBe("full");
    expect(nextSnap("full")).toBe("half");
  });
});

describe("the stamp area drawn while navigating", () => {
  const center = { lat: 34.4, lng: 135.5 };
  const stops = [{ id: "a", ...center, radiusM: 300 }];

  test("every point of the ring is the radius away, and the ring is closed", () => {
    for (const r of [10, 300, 1000]) {
      const ring = circleRing(center, r);
      expect(ring).toHaveLength(65);
      expect(ring[64]).toEqual(ring[0]!);
      for (const p of ring) expect(Math.abs(distanceM(center, p) - r)).toBeLessThan(r * 0.01);
    }
  });
  test("the fence is the target's, with its radius, and says whether the visitor is in it", () => {
    expect(fenceOf(stops, { targetId: "a", inRadius: true, far: false })).toEqual({ ...center, radiusM: 300, inside: true });
  });
  test("no fence without a session, a target, or when far from the course", () => {
    expect(fenceOf(stops, null)).toBeNull();
    expect(fenceOf(stops, { targetId: null, inRadius: false, far: false })).toBeNull();
    expect(fenceOf(stops, { targetId: "a", inRadius: false, far: true })).toBeNull();
    expect(fenceData(null).features).toEqual([]);
  });
  test("the drawn shape is one polygon carrying the inside flag", () => {
    const [feature] = fenceData({ ...center, radiusM: 50, inside: true }).features;
    expect(feature!.properties.inside).toBe(true);
    expect(feature!.geometry.coordinates[0]).toHaveLength(65);
  });
});

describe("stamp areas while browsing", () => {
  const at = { lat: 34.68, lng: 135.49, radiusM: 50 };
  const other = { lat: 34.681, lng: 135.492, radiusM: 120 };
  const stop = (stampAt: typeof at | undefined, status: "open" | "caution" | "closed" | "info" = "open", noStamp = false) => ({ status, stamped: null, ...(stampAt ? { stampAt } : {}), ...(noStamp ? { noStamp } : {}) });

  test("one circle for each stamp place, with its own radius", () => {
    const { features } = stampAreas([stop(at), stop(other, "caution")], null);
    expect(features.map((f) => f.geometry.coordinates[0])).toEqual([at, other].map((a) => circleRing(a, a.radiusM).map((p) => [p.lng, p.lat])));
  });
  test("none for a closed or information place, a place with no stamp, or no saved area", () => {
    expect(stampAreas([stop(at, "closed"), stop(at, "info"), stop(at, "open", true), stop(undefined)], null).features).toEqual([]);
  });
  test("a closed place stamped at its open waypoint keeps that waypoint's circle; a closed waypoint draws none", () => {
    expect(stampAreas([{ ...stop(at, "closed"), stampSource: { spotId: "w", status: "open" } }], null).features).toHaveLength(1);
    expect(stampAreas([{ ...stop(at, "open"), stampSource: { spotId: "w", status: "closed" } }], null).features).toEqual([]);
  });
  test("a stamped place's circle is marked; a shared point only when every place on it is stamped", () => {
    const flags = (...stops: Parameters<typeof stampAreas>[0][number][]) => stampAreas(stops, null).features.map((f) => f.properties.stamped);
    expect(flags({ ...stop(at), stamped: true }, { ...stop(other), stamped: null })).toEqual([true, false]);
    expect(flags({ ...stop(at), stamped: true }, { ...stop(at), stamped: false })).toEqual([false]);
    expect(flags({ ...stop(at), stamped: true }, { ...stop(at), stamped: true })).toEqual([true]);
  });
  test("places sharing one point draw it once", () => {
    expect(stampAreas([stop(at), stop(at)], null).features).toHaveLength(1);
  });
  test("the navigation target is left to its own circle", () => {
    expect(stampAreas([stop(at), stop(other)], { ...at, inside: false }).features).toHaveLength(1);
  });
});

describe("canNavigate", () => {
  const at = { lat: 34.2, lng: 135.1, radiusM: 40 };
  test("only a course with a stamp place that has somewhere to stamp it", () => {
    expect(canNavigate({ stops: null })).toBe(false);
    expect(canNavigate({ stops: [] })).toBe(false);
    expect(canNavigate({ stops: [{ noStamp: true, stampAt: at }] as never })).toBe(false);
    expect(canNavigate({ stops: [{ stampAt: null }] as never })).toBe(false);
    expect(canNavigate({ stops: [{ noStamp: true }, { stampAt: at }] as never })).toBe(true);
  });
});
