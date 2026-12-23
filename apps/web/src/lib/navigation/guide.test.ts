import { describe, expect, test } from "bun:test";
import { cumulativeDistances, type LinePoint } from "./geometry";
import { marksOf, minutesBetween, nextInOrder, nextMark, walkingOrder, walkMinutes } from "./guide";

// Lines drawn in metres east and north of one point.
const LAT = 34.5;
const pt = (e: number, n = 0, ele?: number): LinePoint => [135 + e / (111_320 * Math.cos((LAT * Math.PI) / 180)), LAT + n / 111_320, ele];
const ll = (p: LinePoint) => ({ lng: p[0], lat: p[1] });

describe("marksOf", () => {
  const line = [pt(0), pt(500), pt(500, 500)]; // one square corner, to the left
  const cum = cumulativeDistances(line);

  test("a square corner is a mark, mirrored for a walker coming back; it is not ahead once passed", () => {
    const marks = marksOf(line, cum);
    expect(marks.map((m) => m.kind)).toEqual(["left"]);
    expect(nextMark(marks, 100, 900)).toMatchObject({ kind: "left" });
    expect(nextMark(marks, 900, 100)).toMatchObject({ kind: "right" });
    expect(nextMark(marks, 600, 900)).toBeNull();
    expect(nextMark(marks, 100, 300)).toBeNull(); // the stop comes first
  });

  test("a junction waypoint takes the corner's side and its own words; a danger is a mark anywhere", () => {
    const marks = marksOf(line, cum, [{ kind: "turn", name: "石の道標", ...ll(pt(490, 5)) }, { kind: "danger", name: "崖", ...ll(pt(200)) }, { kind: "turn", name: "遠い", ...ll(pt(200, 300)) }]);
    expect(marks.map((m) => [m.kind, m.name])).toEqual([["danger", "崖"], ["left", "石の道標"]]);
  });

  test("a gentle bend is not a mark, and nothing is announced on a ferry", () => {
    const gentle = [pt(0), pt(500), pt(900, 300)];
    expect(marksOf(gentle, cumulativeDistances(gentle))).toEqual([]);
    expect(marksOf(line, cum, [], [{ from: ll(line[0]!), to: ll(line[2]!), mode: "ferry", minutes: 20 }])).toEqual([]);
  });
});

describe("minutes", () => {
  test("the climb counts one way only, and a ferry takes its typed minutes", () => {
    const line = Array.from({ length: 31 }, (_, i) => pt(i * 100, 0, i <= 10 ? i * 10 : 100)); // 100 m up in the first kilometre
    const cum = cumulativeDistances(line);
    const flat = minutesBetween(cum, undefined, 0, 1000);
    const walk = walkMinutes(line, cum);
    expect(flat).toBeCloseTo(20, 5);
    expect(minutesBetween(cum, walk, 0, 1000)).toBeCloseTo(30, 0);
    expect(minutesBetween(cum, walk, 1000, 0)).toBeCloseTo(20, 0);
    const ferry = walkMinutes(line, cum, [{ from: ll(line[10]!), to: ll(line[30]!), mode: "ferry", minutes: 12 }]);
    expect(minutesBetween(cum, ferry, 1000, 3000)).toBeCloseTo(12, 0);
  });
});

describe("course order", () => {
  const stops = [{ id: "a", radiusM: 30 }, { id: "far", radiusM: 30, offOrder: true as const }, { id: "b", radiusM: 30 }];
  test("a place stamped from elsewhere goes where its waypoint lies", () => {
    expect(walkingOrder(stops, [0, 900, 500])).toEqual([0, 2, 1]);
    expect(walkingOrder(stops, [0, 200, 500])).toEqual([0, 1, 2]);
  });

  test("where the line passes twice, the pass with a stop left soonest is taken", () => {
    const model = { stops: stops.slice(0, 1).concat({ id: "b", radiusM: 30 }), stopAlongM: [0, 3000] };
    expect(nextInOrder(model, () => true, [0, 5000], 1, 10)).toEqual({ i: 0, dir: 1, alongM: 0 });
    expect(nextInOrder(model, (i) => i === 1, [500, 2500], 1, 10)).toEqual({ i: 1, dir: 1, alongM: 2500 });
    expect(nextInOrder(model, () => false, [0], 1, 10)).toBeNull();
  });
});
