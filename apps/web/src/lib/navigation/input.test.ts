import { describe, expect, test } from "bun:test";
import { modelFromMapRoute } from "./input";
import type { MapScreenStop } from "../map-screen";

const stop = (over: Partial<MapScreenStop> = {}) => ({ id: "a", position: { lat: 34.3, lng: 135.1 }, status: "open", ...over }) as MapScreenStop;
const stops = (s: MapScreenStop) => modelFromMapRoute({ line: null, stops: [s], farDistanceM: null }).stops;

describe("the stamp area comes from the saved radius", () => {
  test("position and radius from stampAt", () => {
    expect(stops(stop({ stampAt: { lat: 34.31, lng: 135.11, radiusM: 300 } }))[0]).toMatchObject({ lat: 34.31, lng: 135.11, radiusM: 300 });
  });
  test("no saved radius: not a navigation stop, no value is made up", () => {
    expect(stops(stop())).toEqual([]);
  });
});
