import { describe, expect, test } from "bun:test";
import type { RoutePoint } from "./content";
import { courseLegs } from "./course-legs";
import { rideIndexes, type RideSpan } from "./elevation-profile";
import type { WalkRow } from "./route-stops";

// A walk north to the port (0 to 1.1 km), the ferry (to 5.6 km), the island (to 6.7 km and back) and the same way home.
const at = (lat: number) => ({ lat, lng: 135 });
const lats = [34, 34.005, 34.01, 34.05, 34.055, 34.06, 34.055, 34.05, 34.01, 34.005, 34];
const line = lats.map(at);
const ferry: RideSpan = { from: at(34.01), to: at(34.05), mode: "ferry", minutes: 20 };
const M = 111_195; // metres in a degree of latitude
const row = (atM: number | null) => ({ atM }) as WalkRow;
const rows = [row(0), row(0.01 * M), row(null), row(0.05 * M), row(0.06 * M), row(0.12 * M)];

describe("courseLegs", () => {
  const legs = courseLegs(rows, line, null, [ferry]);

  test("a walked leg has its distance and minutes; the first row and a side trip have none", () => {
    expect(legs[0]).toBeNull();
    expect(legs[2]).toBeNull();
    expect(legs[1]!.walk!.km).toBeCloseTo(1.11, 1);
    expect(legs[1]!.walk!.min).toBeCloseTo(22.2, 0);
    expect(legs[1]!.rides).toEqual([]);
  });

  test("a crossing is a ferry, not a walk", () => {
    expect(legs[3]).toEqual({ walk: null, rides: [{ mode: "ferry", minutes: 20 }], notes: [] });
  });

  test("the way home of a round trip rides the same ferry back, and only its land part is walked", () => {
    expect(legs[5]!.rides).toEqual([{ mode: "ferry", minutes: 20 }]);
    expect(legs[5]!.walk!.km).toBeCloseTo(2.22, 1);
  });

  test("a climb is counted once, from the elevations", () => {
    const up = courseLegs([row(0), row(0.01 * M)], [at(34), at(34.005), at(34.01)], [0, 100, 200], []);
    expect(up[1]!.walk!.climbM).toBeGreaterThan(100);
    expect(up[1]!.walk!.climbM).toBeLessThanOrEqual(201);
  });

  test("a junction is told on the leg it lies on, and one far from the line is not", () => {
    const point = (id: string, lat: number, lng = 135) => ({ id, kind: "turn", position: { lat, lng, verified: true } }) as unknown as RoutePoint;
    const notes = courseLegs(rows, line, null, [ferry], [point("b", 34.007), point("a", 34.004), point("far", 34.005, 135.1)]).map((l) => l?.notes.map((n) => n.id));
    expect(notes[1]).toEqual(["a", "b"]);
    expect(notes[4]).toEqual([]);
  });

  test("no line, no legs", () => expect(courseLegs(rows, null)).toEqual(rows.map(() => null)));
});

describe("rideIndexes on the way back", () => {
  const spans = (rides: RideSpan[], l = line) => rideIndexes(l, rides).map((r) => [r.i0, r.i1]);
  test("a ferry is ridden back between the same ports", () => expect(spans([ferry])).toEqual([[2, 3], [7, 8]]));
  test("a return the editor typed is not doubled", () => expect(spans([ferry, { ...ferry, from: ferry.to, to: ferry.from }])).toHaveLength(2));
  test("a bus may be walked back, and a line that never returns has one ride", () => {
    expect(spans([{ ...ferry, mode: "bus" }])).toEqual([[2, 3]]);
    expect(spans([ferry], line.slice(0, 6))).toEqual([[2, 3]]);
  });
});
