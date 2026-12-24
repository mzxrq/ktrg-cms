import { describe, expect, test } from "bun:test";
import type { RoutePoint, SpotListItem } from "./content";
import { journeyOf, neighboursOf, roleLabel, stopRoles, trailStops, walkRows, type Journey, type TrailStop } from "./route-stops";

const spot = (id: string, over: Partial<SpotListItem> = {}): SpotListItem => ({
  id, nameJa: id, nameEn: null, status: "open", stamped: null, position: { lat: 34.3, lng: 135.1, verified: true }, ...over,
});
const point = (id: string, over: Partial<RoutePoint> = {}): RoutePoint => ({
  id, kind: "toilet", nameJa: id, nameEn: null, descriptionJa: null, descriptionEn: null, position: { lat: 34.3, lng: 135.1, verified: true }, ...over,
});
const ids = (stops: ReturnType<typeof trailStops>) => stops.map((s) => (s.type === "stamp" ? s.spot.id : s.point.id));

describe("trailStops", () => {
  test("stamp places and other places come in one list, in the order of the walk", () => {
    const stops = trailStops({
      spots: [spot("a", { sortOrder: 1 }), spot("b", { sortOrder: 4 })],
      points: [point("wc", { sortOrder: 2 }), point("bus", { kind: "bus_stop", sortOrder: 5 })],
    });
    expect(ids(stops)).toEqual(["a", "wc", "b", "bus"]);
  });

  test("only stamp places are numbered; places without a stamp and side trips have no number", () => {
    const stops = trailStops({
      spots: [spot("a", { sortOrder: 1 }), spot("b", { sortOrder: 4 }), spot("side", { sortOrder: 5, stopBy: true })],
      points: [point("wc", { sortOrder: 2 }), point("bus", { kind: "bus_stop", sortOrder: 6 }), point("view", { kind: "view", sortOrder: 7, stopBy: true })],
    });
    expect(stops.map((s) => [s.type === "stamp" ? s.spot.id : s.point.id, s.number])).toEqual([["a", 1], ["wc", null], ["b", 2], ["side", null], ["bus", null], ["view", null]]);
  });

  test("turns and dangers only guide the way, so they are not listed", () => {
    const stops = trailStops({ spots: [spot("a", { sortOrder: 1 })], points: [point("t", { kind: "turn", sortOrder: 2 }), point("d", { kind: "danger", sortOrder: 3 })] });
    expect(ids(stops)).toEqual(["a"]);
  });

  test("without an order, stamp places come first and the others follow", () => {
    expect(ids(trailStops({ spots: [spot("a"), spot("b")], points: [point("wc")] }))).toEqual(["a", "b", "wc"]);
  });
});

describe("journeyOf", () => {
  const far = { lat: 34.4, lng: 135.2, verified: true };
  const near = { lat: 34.3015, lng: 135.1, verified: true };
  const named = (j: ReturnType<typeof journeyOf>, which: "start" | "goal" | "turnaround") => {
    const stop = j?.[which];
    return stop ? (stop.type === "stamp" ? stop.spot.id : stop.point.id) : null;
  };

  test("with nothing saved, a goal far from the start is one-way", () => {
    const j = journeyOf(trailStops({ spots: [spot("a", { sortOrder: 1 }), spot("b", { sortOrder: 2, position: far })], points: [] }));
    expect(j?.style).toBe("one_way");
    expect([named(j, "start"), named(j, "goal")]).toEqual(["a", "b"]);
  });

  test("with nothing saved, a goal near the start is not guessed to be a loop or an out-and-back", () => {
    const j = journeyOf(trailStops({ spots: [spot("a", { sortOrder: 1 }), spot("b", { sortOrder: 2, position: near })], points: [] }));
    expect(j?.style).toBeNull();
  });

  test("what the admin saved wins over the distance", () => {
    const stops = trailStops({ spots: [spot("a", { sortOrder: 1 }), spot("b", { sortOrder: 2, position: far })], points: [] });
    expect(journeyOf(stops, "loop")?.style).toBe("loop");
    expect(journeyOf(stops, "one_way")?.style).toBe("one_way");
  });

  test("an out-and-back walk turns round at the place farthest from the start", () => {
    const stops = trailStops({
      spots: [spot("a", { sortOrder: 1 }), spot("mid", { sortOrder: 2, position: { lat: 34.35, lng: 135.1, verified: true } }), spot("top", { sortOrder: 3, position: far }), spot("back", { sortOrder: 4, position: near })],
      points: [],
    });
    const j = journeyOf(stops, "out_and_back");
    expect(named(j, "turnaround")).toBe("top");
    expect(named(journeyOf(stops, "loop"), "turnaround")).toBeNull();
  });

  test("a side trip is not the goal, and a single place has no goal", () => {
    const stops = trailStops({ spots: [spot("a", { sortOrder: 1 }), spot("b", { sortOrder: 2, position: far }), spot("side", { sortOrder: 3, stopBy: true })], points: [] });
    expect(named(journeyOf(stops), "goal")).toBe("b");
    expect(journeyOf(trailStops({ spots: [spot("a")], points: [] }))?.goal).toBeNull();
    expect(journeyOf([])).toBeNull();
  });

  test("a place without a position is never called far", () => {
    const j = journeyOf(trailStops({ spots: [spot("a", { sortOrder: 1 }), spot("b", { sortOrder: 2, position: null })], points: [] }));
    expect(j?.style).toBeNull();
  });
});

describe("stopRoles", () => {
  const stop = (id: string): TrailStop => ({ type: "point", point: { id } as RoutePoint, number: 1 });
  const journey = (style: Journey["style"], extra: Partial<Journey> = {}): Journey => ({ start: stop("a"), goal: stop("c"), style, turnaround: null, ...extra });

  test("a one-way walk has a start and a goal", () => {
    expect([...stopRoles(journey("one_way"))]).toEqual([["a", "start"], ["c", "goal"]]);
  });
  test("a round trip begins and ends in one place", () => {
    expect([...stopRoles(journey("loop"))]).toEqual([["a", "both"]]);
  });
  test("an out-and-back also names its turnaround as a goal", () => {
    expect([...stopRoles(journey("out_and_back", { turnaround: stop("b") }))]).toEqual([["a", "both"], ["b", "goal"]]);
  });
  test("no journey, no roles", () => {
    expect(stopRoles(null).size).toBe(0);
  });
});

test("roleLabel speaks the role, and says nothing for an ordinary stop", () => {
  const w = { start: "スタート", goal: "ゴール" };
  expect([roleLabel("start", w), roleLabel("goal", w), roleLabel("both", w), roleLabel(undefined, w)]).toEqual(["スタート", "ゴール", "スタート・ゴール", null]);
});

describe("walkRows", () => {
  // A line going north 0.02° (about 2.2 km) and back down, so its end is its start.
  const at = (lat: number) => ({ lat, lng: 135.1, verified: true });
  const out = [at(34.3), at(34.31), at(34.32)];
  const loopLine = [...out, at(34.31), at(34.3)];
  const route = { spots: [spot("st", { position: at(34.3) }), spot("mid", { position: at(34.31) }), spot("top", { position: at(34.32) })], points: [] };
  const rows = (style: Journey["style"], line = loopLine) => {
    const trail = trailStops(route);
    return walkRows(trail, journeyOf(trail, style), line).map((r) => [r.key, r.role, r.legKm]);
  };

  test("a round trip ends with its start again, as the goal, measured to the end of the line", () => {
    expect(rows("loop")).toEqual([["st", "start", null], ["mid", null, 1.1], ["top", null, 1.1], ["st:goal", "goal", 2.2]]);
  });

  test("a one-way walk names its last place the goal and adds no extra row", () => {
    expect(rows("one_way", out)).toEqual([["st", "start", null], ["mid", null, 1.1], ["top", "goal", 1.1]]);
  });

  test("an out-and-back marks the turnaround and comes back to the start", () => {
    expect(rows("out_and_back").map((r) => r[1])).toEqual(["start", null, "turnaround", "goal"]);
  });

  test("without a line there are no distances, and a place far off the line is not measured", () => {
    expect(rows("loop", []).every((r) => r[2] === null)).toBe(true);
    const trail = trailStops({ spots: [spot("st", { position: at(34.3) }), spot("off", { position: { lat: 34.31, lng: 135.2, verified: true } })], points: [] });
    expect(walkRows(trail, journeyOf(trail, "one_way"), out).map((r) => r.legKm)).toEqual([null, null]);
  });
});

test("neighboursOf: the stops either side, side trips passed over, and minutes only between stamp places that follow each other", () => {
  const took = (minutes: number) => ({ fromPrev: { km: 1, minutes } });
  const trail = trailStops({
    spots: [spot("a", { sortOrder: 1 }), spot("b", { sortOrder: 2, ...took(20) }), spot("side", { sortOrder: 3, stopBy: true }), spot("c", { sortOrder: 4, ...took(30) }), spot("d", { sortOrder: 6, ...took(40) })],
    points: [point("wc", { sortOrder: 5 })],
  });
  const seen = (id: string) => {
    const n = neighboursOf(trail, id);
    return [n.before && ids([n.before])[0], n.minutesBefore, n.after && ids([n.after])[0], n.minutesAfter];
  };
  expect(seen("a")).toEqual([null, null, "b", 20]);
  expect(seen("b")).toEqual(["a", 20, "c", null]);
  expect(seen("d")).toEqual(["wc", null, null, null]);
  expect(seen("gone")).toEqual([null, null, null, null]);
});
