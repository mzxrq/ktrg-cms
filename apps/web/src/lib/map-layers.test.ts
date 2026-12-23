import { describe, expect, test } from "bun:test";
import { askedGroup, defaultLayers, firstLayers, moundStops, offeredLayers } from "./map-layers";
import type { MapScreenRoute, MapScreenStop } from "./map-screen";

const stop = (id: string, kind?: MapScreenStop["kind"]): MapScreenStop => ({
  id,
  order: 1,
  name: id,
  nameLang: "ja",
  label: id,
  position: { lat: 34.4, lng: 135.5 },
  kind,
  stamped: null,
  status: "open",
  href: "/",
  description: null,
  statusNoteJa: null, statusNoteEn: null,
  statusUpdatedAt: null,
  photo: null,
});

const route = (over: Partial<MapScreenRoute> = {}) => ({ id: "r", points: [], stops: null, ...over }) as unknown as MapScreenRoute;

describe("moundStops", () => {
  test("lists only the mounds, with their course", () => {
    const r = route({ stops: [stop("a", "mound"), stop("b", "temple"), stop("c")] });
    expect(moundStops([r, route()]).map((m) => [m.route, m.stop.id])).toEqual([[r, "a"]]);
  });
});

describe("offeredLayers", () => {
  test("offers only what there is to show", () => {
    expect(offeredLayers([route()])).toEqual([]);
    const withData = route({
      stops: [stop("a", "mound")],
      points: [
        { id: "p1", category: "toilet", name: "t", nameLang: "ja", position: { lat: 1, lng: 2 } },
        { id: "p2", category: "other", name: "o", nameLang: "ja", position: { lat: 1, lng: 2 } },
      ],
    });
    // "other" has no button; toilets belong to the "rest" group.
    expect(offeredLayers([withData])).toEqual(["rest"]);
  });

  test("side trips get a button only when a course has one, and are not on at first", () => {
    const withSide = route({ sideLines: [[{ lat: 1, lng: 2 }, { lat: 1.1, lng: 2.1 }]] });
    expect(offeredLayers([withSide])).toEqual(["side"]);
    expect(defaultLayers.has("side")).toBe(false);
  });
});

test("the list of places opens the map with its own kind of place on, and nothing unknown is taken from the address", () => {
  expect([...firstLayers(askedGroup("rest"))]).toEqual(["courses", "rest"]);
  expect(firstLayers(askedGroup("all"))).toBe(defaultLayers);
  expect(askedGroup("courses")).toBeNull();
  expect(firstLayers(askedGroup(undefined))).toBe(defaultLayers);
});
