import { describe, expect, test } from "bun:test";
import { legTime, timesFromPrevious } from "./leg-times";
import type { LngLatEle } from "./admin/line";

// About 1.1 km per 0.01 degree of latitude.
const flat: LngLatEle[] = [[135, 34], [135, 34.01], [135, 34.02], [135, 34.03]];

describe("legTime", () => {
  test("flat ground is 3 km/h, rounded to 5 minutes", () => {
    expect(legTime(flat.slice(0, 2))).toEqual({ km: 1.11, minutes: 20 });
  });

  test("climbing adds an hour for every 600 m", () => {
    const up: LngLatEle[] = [[135, 34, 0], [135, 34.01, 300], [135, 34.02, 600]];
    expect(legTime(up)!.minutes).toBe(Math.round(((2.22 / 3 + 1) * 60) / 5) * 5);
  });

  test("a line of no length has no time", () => {
    expect(legTime([[135, 34], [135, 34]])).toBeNull();
  });
});

describe("timesFromPrevious", () => {
  const at = (id: string, lat: number, extra: { stopBy?: boolean } = {}) => ({ id, position: { lat, lng: 135 }, ...extra });

  test("each place after the first gets the time of the line from the one before", () => {
    const times = timesFromPrevious([at("a", 34), at("b", 34.01), at("c", 34.03)], flat);
    expect([...times.keys()]).toEqual(["b", "c"]);
    expect(times.get("b")!.minutes).toBeLessThan(times.get("c")!.minutes);
  });

  test("the climb counts although the places themselves carry no height", () => {
    const hill = Array.from({ length: 21 }, (_, i): LngLatEle => [135, 34 + i / 1000, i * 30]);
    const minutes = (line: LngLatEle[]) => timesFromPrevious([at("a", 34), at("b", 34.02)], line).get("b")!.minutes;
    expect(minutes(hill)).toBeGreaterThan(minutes(flat.slice(0, 3)));
  });

  test("a side trip is skipped, and places that do not follow the line get no times", () => {
    expect([...timesFromPrevious([at("a", 34), at("side", 34.015, { stopBy: true }), at("b", 34.03)], flat).keys()]).toEqual(["b"]);
    expect(timesFromPrevious([at("a", 34), at("far", 35.5)], flat).size).toBe(0);
  });

  test("the minutes typed for a ferry replace the walking estimate to that place, with the mode", () => {
    const times = timesFromPrevious([at("a", 34), at("port", 34.01), at("island", 34.03)], flat, [{ spotId: "island", mode: "ferry", minutes: 20 }]);
    expect(times.get("island")).toMatchObject({ minutes: 20, mode: "ferry" });
    expect(times.get("port")?.mode).toBeUndefined();
  });

  test("a ride also applies when the stops do not follow the line (a crossing has no walkable line)", () => {
    const times = timesFromPrevious([at("a", 34), at("island", 35.5)], flat, [{ spotId: "island", mode: "ferry", minutes: 20 }]);
    expect(times.get("island")).toEqual({ km: 0, minutes: 20, mode: "ferry" });
  });
});
