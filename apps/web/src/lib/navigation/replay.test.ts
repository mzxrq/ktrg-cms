import { describe, expect, test } from "bun:test";
import type { PublicSpot } from "../api-content-types";
import { modelFromRoute } from "./input";
import type { LinePoint } from "./geometry";
import { replay, seededRandom, simOptions, simulatedGeo, walkAlong, type ReplayResult } from "./replay";

// Walks at a desk (docs/navigation-v3-plan.md, N3-1). Lines are drawn in metres east and north of one point.
const LAT = 34.5;
const LNG = 135.6;
const pt = (eastM: number, northM = 0): LinePoint => [LNG + eastM / (111_320 * Math.cos((LAT * Math.PI) / 180)), LAT + northM / 111_320];
const spot = (id: string, at: LinePoint, sortOrder: number): PublicSpot =>
  ({ id, routeId: "r", stampable: true, position: { lat: at[1], lng: at[0], verified: true }, radiusM: 30, status: "open", sortOrder }) as PublicSpot;
const modelOf = (line: LinePoint[], stops: PublicSpot[]) => modelFromRoute({ line: { type: "LineString", coordinates: line as [number, number][] } }, stops);

// A straight 2 km course with three stamp places.
const straight = Array.from({ length: 41 }, (_, i) => pt(i * 50));
const straightModel = modelOf(straight, [spot("a", pt(400), 1), spot("b", pt(1200), 2), spot("c", pt(1900), 3)]);

// A climb of switchbacks: 600 m north, each 40 m leg swinging 30 m east and back. A single path, no choice anywhere.
const zigzag = [pt(0, 0), ...Array.from({ length: 15 }, (_, i) => pt(i % 2 === 0 ? 30 : 0, (i + 1) * 40))];
const zigzagModel = modelOf(zigzag, [spot("top", zigzag[zigzag.length - 1]!, 1)]);

const cues = (r: ReplayResult, kind: string) => r.frames.filter((f) => f.cue?.kind === kind).length;

describe("walkAlong", () => {
  test("the same seed gives the same walk; backwards starts at the end", () => {
    expect(walkAlong(straight, { noiseM: 20, seed: 7 })).toEqual(walkAlong(straight, { noiseM: 20, seed: 7 }));
    const back = walkAlong(straight, { speedMps: -1.2 });
    expect(back[0]!.lng).toBeCloseTo(straight[straight.length - 1]![0], 9);
    expect(back[back.length - 1]!.lng).toBeCloseTo(straight[0]![0], 9);
  });

  test("seededRandom stays between 0 and 1", () => {
    const r = seededRandom(3);
    for (let i = 0; i < 100; i++) expect(r()).toBeGreaterThanOrEqual(0);
  });
});

describe("replayed walks", () => {
  test("a clean walk stamps every place in order, says each arrival once, and never says off route", async () => {
    const r = await replay(straightModel, walkAlong(straight), { stampOnArrival: true });
    expect(r.stamped).toEqual(["a", "b", "c"]);
    expect(cues(r, "arrived")).toBe(3);
    expect(cues(r, "offRoute")).toBe(0);
    expect(r.frames.at(-1)!.snapshot.state.targetId).toBeNull();
  });

  test("under trees (GPS off by up to 35 m) the walk still stamps everything", async () => {
    const r = await replay(straightModel, walkAlong(straight, { noiseM: 35, accuracyM: 40, seed: 11 }), { stampOnArrival: true });
    expect(r.stamped).toEqual(["a", "b", "c"]);
    expect(cues(r, "offRoute")).toBe(0); // the jitter never reads as leaving the course
  });

  test("walking past a place without stamping asks about it", async () => {
    const r = await replay(straightModel, walkAlong(straight));
    expect(r.frames.map((f) => f.snapshot.passedId).find(Boolean)).toBe("a");
  });

  test("walking the wrong way along the line is said once, and the target stays", async () => {
    const r = await replay(straightModel, walkAlong(straight, { speedMps: -1.2, fromM: 1000 }), { stamped: ["a"] });
    const first = r.frames.slice(0, 40);
    expect(first.every((f) => f.snapshot.state.targetId === "b")).toBe(true);
    expect(first.at(-1)!.snapshot.state.distanceM!).toBeGreaterThan(first[0]!.snapshot.state.distanceM! + 200);
    expect(first.flatMap((f) => (f.cue ? [f.cue.kind] : []))).toEqual(["wrongWay"]);
    expect(first.at(-1)!.snapshot.state.wrongWay).toBe(true);
  });

  test("600 m of switchbacks with no choice anywhere is said once", async () => {
    const r = await replay(zigzagModel, walkAlong(zigzag));
    expect(r.frames.flatMap((f) => (f.cue && f.cue.kind !== "arrived" ? [f.cue] : []))).toMatchObject([{ kind: "soon", turn: "winding" }]);
  });

  // Out 800 m to a shrine and back the same way to a fork, then on: two stops are passed on the way out, before their turn.
  const spur = [...Array.from({ length: 17 }, (_, i) => pt(i * 50)), ...Array.from({ length: 12 }, (_, i) => pt(750 - i * 50)), ...Array.from({ length: 12 }, (_, i) => pt(200, (i + 1) * 50))];
  const spurModel = modelOf(spur, [spot("start", pt(0), 1), spot("shrine", pt(800), 2), spot("house", pt(400), 3), spot("end", pt(200, 600), 4)]);

  test("up to a shrine and back the same way: no wrong way, no turning back, whatever the GPS does", async () => {
    for (const noiseM of [0, 10, 25]) {
      const r = await replay(spurModel, walkAlong(spur, { noiseM, accuracyM: 5 + noiseM, seed: 5 }), { stampOnArrival: true });
      expect(r.stamped).toEqual(["start", "house", "shrine", "end"]); // the house is stamped in passing; the shrine stays the goal
      expect(cues(r, "wrongWay")).toBe(0);
    }
  });

  test("without a stamp, a skip or a choice, the goal never changes on its own", async () => {
    const r = await replay(straightModel, walkAlong(straight, { noiseM: 35, accuracyM: 40, seed: 3, toM: 1000 }), { stamped: ["a"] });
    expect(new Set(r.frames.map((f) => f.snapshot.state.targetId))).toEqual(new Set(["b"]));
  });

  test("a loop begins at its first stop, not at the end that lies in the same place", async () => {
    const loop = [pt(0), pt(500), pt(500, 500), pt(0, 500), pt(0, 1)];
    const m = modelOf(loop, [spot("station", pt(0), 1), spot("east", pt(500, 200), 2), spot("north", pt(100, 500), 3)]);
    const r = await replay(m, walkAlong(loop), { stampOnArrival: true });
    expect(r.stamped).toEqual(["station", "east", "north"]);
  });

  test("starting from the goal, the course is followed backwards", async () => {
    const r = await replay(straightModel, walkAlong(straight, { speedMps: -1.2, fromM: 1900 }), { stampOnArrival: true });
    expect(r.stamped).toEqual(["c", "b", "a"]);
    expect(cues(r, "wrongWay")).toBe(0);
  });

  test("far from the course it says so (train or bus), and near it guides on foot again", async () => {
    const far = pt(0, 6000);
    const r = await replay(straightModel, [
      { lat: far[1], lng: far[0], accuracyM: 10, tMs: 0 },
      ...walkAlong(straight, { toM: 200 }).map((f) => ({ ...f, tMs: f.tMs + 5000 })),
    ]);
    expect(r.frames[0]!.snapshot.state.far).toBe(true);
    expect(r.frames.at(-1)!.snapshot.state.far).toBe(false);
    expect(r.frames.at(-1)!.snapshot.state.mode).toBe("line");
  });

  test("fixes too poor to use are counted and never become the position", async () => {
    const r = await replay(straightModel, walkAlong(straight, { accuracyM: 150, toM: 300 }));
    const last = r.frames.at(-1)!.snapshot;
    expect(last.position).toBeNull();
    expect(last.state.ignoredFixes).toBe(r.frames.length);
  });
});

describe("the simulator", () => {
  test("simOptions reads the address", () => {
    expect(simOptions("?x=1")).toBeNull();
    expect(simOptions("?navsim=1&speed=-2&noise=0&from=300")).toEqual({ speedMps: -2, noiseM: 0, fromM: 300, accuracyM: undefined });
    expect(simOptions("?navsim")).toEqual({ speedMps: undefined, noiseM: undefined, fromM: undefined, accuracyM: undefined });
  });

  test("simulatedGeo walks with the clock and stops on clearWatch", () => {
    let now = 0;
    const geo = simulatedGeo(straight, { speedMps: 10, noiseM: 0 }, () => now);
    const lngs: number[] = [];
    const id = geo.watchPosition((p) => lngs.push(p.coords.longitude), () => {}, { enableHighAccuracy: true, maximumAge: 0, timeout: 1 });
    expect(lngs[0]).toBeCloseTo(straight[0]![0], 9);
    now = 10_000; // 100 m on
    geo.clearWatch(id);
    const again = geo.watchPosition((p) => lngs.push(p.coords.longitude), () => {}, { enableHighAccuracy: true, maximumAge: 0, timeout: 1 });
    expect(lngs[1]).toBeCloseTo(pt(100)[0], 5); // within a metre (the line's metres are flat, the earth is not)
    geo.clearWatch(again);
  });
});
