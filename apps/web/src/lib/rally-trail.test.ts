import { describe, expect, test } from "bun:test";
import { trailStops, walkerAt, type TrailPlace } from "./rally-trail";

const place = (id: string, status: TrailPlace["status"] = "open"): TrailPlace => ({ id, status, nameJa: id, nameEn: null, photoUrl: null, descriptionJa: null, descriptionEn: null });

describe("trailStops", () => {
  test("marks stamped places, the first one not yet stamped as next, and the rest as todo", () => {
    const stops = trailStops([place("a"), place("b"), place("c"), place("d")], new Set(["a", "b"]));
    expect(stops.map((s) => [s.number, s.state])).toEqual([[1, "stamped"], [2, "stamped"], [3, "next"], [4, "todo"]]);
  });

  test("two places of one seal are each a stop, under one number (a sutra mound with two places)", () => {
    const stops = trailStops([{ ...place("m2"), slot: 2 }, { ...place("m3a"), slot: 3 }, { ...place("m3b"), slot: 3 }, { ...place("m4"), slot: 4 }], new Set(["m2", "m3a"]));
    expect(stops.map((s) => [s.number, s.state])).toEqual([[1, "stamped"], [2, "stamped"], [2, "next"], [3, "todo"]]);
  });

  test("nothing stamped: the first place is next", () => {
    expect(trailStops([place("a"), place("b")], new Set()).map((s) => s.state)).toEqual(["next", "todo"]);
  });

  test("a place that offers no stamp is info: never next, never numbered", () => {
    const stops = trailStops([place("a"), place("i", "info"), place("b")], new Set(["a"]));
    expect(stops.map((s) => [s.number, s.state])).toEqual([[1, "stamped"], [null, "info"], [2, "next"]]);
  });

  test("a closed place counts as done, so the walker moves past it, but it is never called stamped", () => {
    const stops = trailStops([place("a", "closed"), place("b")], new Set());
    expect(stops.map((s) => s.state)).toEqual(["closed", "next"]);
    expect(walkerAt(trailStops([place("a"), place("b", "closed")], new Set(["a"])))).toBe(1);
  });

  test("a closed place stamped before it closed stays stamped", () => {
    expect(trailStops([place("a", "closed")], new Set(["a"]))[0]!.state).toBe("stamped");
  });

  test("everything stamped: no next", () => {
    expect(trailStops([place("a"), place("b")], new Set(["a", "b"])).map((s) => s.state)).toEqual(["stamped", "stamped"]);
  });
});

describe("walkerAt", () => {
  test("stands at the next place; at the last stamped one when all are done; at the first when there are none", () => {
    const part = trailStops([place("a"), place("b"), place("c")], new Set(["a"]));
    expect(walkerAt(part)).toBe(1);
    expect(walkerAt(trailStops([place("a"), place("b")], new Set(["a", "b"])))).toBe(1);
    expect(walkerAt([])).toBe(0);
  });

  test("an info place is never where the walker stands", () => {
    expect(walkerAt(trailStops([place("a"), place("i", "info")], new Set(["a"])))).toBe(0);
  });
});
