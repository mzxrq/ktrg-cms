import { describe, expect, test } from "bun:test";
import {
  boundsOf,
  englishMaxZoom,
  gsiAttribution,
  gsiTileListUrl,
  gsiTileUrl,
  lineFeature,
  mapStyle,
  markerKind,
  nextStopId,
  pinScale,
  routeLineLayers,
  sideLineCollection,
  sideLineLayers,
  terrainLayerId,
  zoomLimits,
  showTerrain,
  terrainToggleIds,
} from "./map";
import { defaultMapSettings } from "./map-settings";

describe("GSI tiles", () => {
  test("tile addresses come from the GSI host in the xyz pattern", () => {
    expect(gsiTileUrl("std")).toBe("https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png");
    expect(gsiTileUrl("relief")).toBe("https://cyberjapandata.gsi.go.jp/xyz/relief/{z}/{x}/{y}.png");
  });

  test("the credit names GSI and links to the tile list, as the terms require", () => {
    expect(gsiAttribution).toContain("国土地理院");
    expect(gsiAttribution).toContain(gsiTileListUrl);
    expect(gsiAttribution).toContain('rel="noopener noreferrer"');
  });

  test("the style uses GSI's raster tiles and, for the hillshade, its elevation tiles, with the terrain overlay hidden at first", () => {
    const style = mapStyle();
    expect(Object.keys(style.sources)).toEqual(["gsi-base", "gsi-dem"]);
    expect(style.sources["gsi-base"]?.type).toBe("raster");
    expect(style.sources["gsi-dem"]?.type).toBe("raster-dem");
    for (const source of Object.values(style.sources)) {
      expect("attribution" in source && source.attribution).toContain("国土地理院");
    }
    const base = style.sources["gsi-base"];
    expect(base && "tiles" in base && base.tiles?.every((t) => t.startsWith("https://cyberjapandata.gsi.go.jp/"))).toBe(true);
    expect(style.layers.find((l) => l.id === terrainLayerId)?.layout?.visibility).toBe("none");
  });

  test("the terrain button switches the terrain layer and every contour layer, and nothing else", () => {
    const layers = [{ id: "land" }, { id: "c1", "source-layer": "contour" }, { id: "road", "source-layer": "road" }, { id: terrainLayerId }, { id: "c2", "source-layer": "contour" }];
    expect(terrainToggleIds(layers)).toEqual(["c1", terrainLayerId, "c2"]);
    const set: string[] = [];
    showTerrain({ getStyle: () => ({ layers }), setLayoutProperty: (id, _n, v) => set.push(`${id}:${v}`) }, false);
    expect(set).toEqual(["c1:none", `${terrainLayerId}:none`, "c2:none"]);
  });

  test("a background layer sits under the tiles so missing tiles are not holes", () => {
    const ids = mapStyle().layers.map((l) => l.id);
    expect(ids[0]).toBe("background");
    expect(ids.indexOf("background")).toBeLessThan(ids.indexOf("gsi-base"));
  });

  test("the settings choose the tiles: base map, terrain kind, strength", () => {
    const plain = mapStyle({ base: "pale", terrain: "relief", terrainOpacity: 0.3, saturation: 0, contrast: 0, labelScale: 1, iconScale: 1, lineScale: 1, terrain3d: false, shadeShadow: "#5b4636", shadeHighlight: "#fffaf0", shadeAccent: "#5b4636", shadeDirection: 315 });
    const base = plain.sources["gsi-base"];
    const terrain = plain.sources["gsi-terrain"];
    expect(base && "tiles" in base ? base.tiles?.[0] : "").toContain("/pale/");
    expect(terrain && "tiles" in terrain ? terrain.tiles?.[0] : "").toContain("/relief/");
    expect(terrain && "maxzoom" in terrain ? terrain.maxzoom : 0).toBe(15);
    expect(plain.layers.find((l) => l.id === terrainLayerId)?.paint).toEqual({ "raster-opacity": 0.3 });

    // The hillshade is drawn by MapLibre from the elevation tiles, in the chosen colours and light, at the terrain strength.
    const hill = mapStyle({ ...defaultMapSettings, base: "std", terrainOpacity: 0.6, shadeShadow: "#112233", shadeHighlight: "#ffeedd", shadeAccent: "#445566", shadeDirection: 90 });
    expect(hill.sources["gsi-terrain"]).toBeUndefined();
    const layer = hill.layers.find((l) => l.id === terrainLayerId);
    expect(layer).toMatchObject({ type: "hillshade", source: "gsi-dem", minzoom: 6, layout: { visibility: "none" } });
    expect(layer?.paint).toMatchObject({ "hillshade-shadow-color": "#112233", "hillshade-highlight-color": "#ffeedd", "hillshade-accent-color": "#445566", "hillshade-illumination-direction": 90 });
    // The strength curve by zoom, scaled by the slider: 0.6 is 1.2 times the curve drawn at 0.5.
    expect(layer?.paint).toMatchObject({ "hillshade-exaggeration": ["interpolate", ["linear"], ["zoom"], 6, 0.096, 10, 0.264, 14, 0.24, 16, 0.096] });
  });

  test("the other base maps and the calming settings reach the style", () => {
    const photo = mapStyle({ ...defaultMapSettings, base: "photo" });
    const photoBase = photo.sources["gsi-base"];
    expect(photoBase && "tiles" in photoBase ? photoBase.tiles?.[0] : "").toBe("https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg");
    const blank = mapStyle({ ...defaultMapSettings, base: "blank" }).sources["gsi-base"];
    expect(blank && "maxzoom" in blank ? blank.maxzoom : 0).toBe(14);
    const fixed = { "raster-brightness-min": 0.02, "raster-brightness-max": 0.96, "raster-fade-duration": 150 };
    expect(mapStyle({ ...defaultMapSettings, saturation: 0, contrast: 0 }).layers.find((l) => l.id === "gsi-base")?.paint).toEqual(fixed);
    // The built-in look (2026-12-03): a touch more colour and contrast than GSI draws.
    expect(mapStyle(defaultMapSettings).layers.find((l) => l.id === "gsi-base")?.paint).toEqual({ "raster-saturation": 0.05, "raster-contrast": 0.12, ...fixed });
    const calm = mapStyle({ ...defaultMapSettings, saturation: -0.4, contrast: -0.1 });
    expect(calm.layers.find((l) => l.id === "gsi-base")?.paint).toEqual({ "raster-saturation": -0.4, "raster-contrast": -0.1, ...fixed });
  });

  test("zoom limits match the real tile ranges", () => {
    expect(zoomLimits).toEqual({ min: 5, max: 18, reliefMax: 15, hillshadeMax: 16 });
  });
});

describe("geometry", () => {
  const points = [
    { lat: 34.25, lng: 135.1 },
    { lat: 34.3, lng: 135.15 },
    { lat: 34.27, lng: 135.12 },
  ];

  test("bounds are [west, south] to [east, north] in lng, lat order", () => {
    expect(boundsOf(points)).toEqual([
      [135.1, 34.25],
      [135.15, 34.3],
    ]);
    expect(boundsOf([])).toBeNull();
  });

  test("the line is a GeoJSON LineString in lng, lat order", () => {
    const feature = lineFeature(points);
    expect(feature.geometry.type).toBe("LineString");
    expect(feature.geometry.coordinates[0]).toEqual([135.1, 34.25]);
    expect(feature.geometry.coordinates).toHaveLength(3);
  });

  test("an approximate line is dashed, a real path is solid", () => {
    const approx = routeLineLayers("route", true).find((l) => l.id === "route-line");
    const real = routeLineLayers("route", false).find((l) => l.id === "route-line");
    expect(approx?.paint && "line-dasharray" in approx.paint).toBe(true);
    expect(real?.paint && "line-dasharray" in real.paint).toBe(false);
    expect(routeLineLayers("route", true)[0]?.id).toBe("route-casing");
  });
});

describe("markers", () => {
  test("signed out is neutral; signed in is stamped, next or todo", () => {
    expect(markerKind(null, false)).toBe("neutral");
    expect(markerKind(true, false)).toBe("stamped");
    expect(markerKind(false, true)).toBe("next");
    expect(markerKind(false, false)).toBe("todo");
  });

  test("the next stop is the first one not stamped", () => {
    expect(nextStopId([{ id: "a", stamped: true }, { id: "b", stamped: false }, { id: "c", stamped: false }])).toBe("b");
  });

  test("there is no next stop when signed out or when all are stamped", () => {
    expect(nextStopId([{ id: "a", stamped: null }, { id: "b", stamped: null }])).toBeNull();
    expect(nextStopId([{ id: "a", stamped: true }])).toBeNull();
    expect(nextStopId([])).toBeNull();
  });
});

describe("editor base maps", () => {
  test("every choice has a hidden layer in the style, and only the chosen one shows", async () => {
    const { editorBaseLayerIds, editorBaseVisibility, editorBases, editorStyle } = await import("./map");
    const ids = editorStyle().layers.map((l) => l.id);
    for (const b of editorBases) expect(ids).toContain(editorBaseLayerIds[b]);
    // The terrain overlay stays on top of whichever base is chosen.
    expect(ids.indexOf("gsi-terrain")).toBeGreaterThan(ids.indexOf("base-topo"));
    expect(Object.values(editorBaseVisibility("topo")).filter((v) => v === "visible")).toHaveLength(1);
    expect(editorBaseVisibility("topo")["base-topo"]).toBe("visible");
    expect(editorBaseVisibility("std")["gsi-base"]).toBe("visible");
  });
});

describe("side trips and pin size", () => {
  // A width is a number or a zoom interpolation ["interpolate", ["linear"], ["zoom"], z1, w1, z2, w2, ...]: then its thinnest.
  const width = (layer: { paint?: unknown } | undefined) => {
    const w = (layer!.paint as { "line-width": number | unknown[] })["line-width"];
    return typeof w === "number" ? w : Math.min(...(w.slice(3).filter((_, i) => i % 2 === 1) as number[]));
  };

  test("a side trip is a thinner dashed blue line than the route's own", () => {
    const [casing, line] = sideLineLayers("side");
    expect(line!.paint).toMatchObject({ "line-color": "#1e50a2", "line-dasharray": [2, 1.5] });
    const main = routeLineLayers("route", false);
    expect(width(line)).toBeLessThan(width(main[1]));
    expect(width(casing)).toBeLessThan(width(main[0]));
  });

  test("a side trip with fewer than two points is not drawn", () => {
    expect(sideLineCollection([[{ lat: 34, lng: 135 }], [{ lat: 34, lng: 135 }, { lat: 34.01, lng: 135.01 }]]).features).toHaveLength(1);
  });

  test("pins shrink as the map zooms out, never below just over half, and are full size when walking", () => {
    expect(pinScale(17)).toBe(1);
    expect(pinScale(15)).toBe(1);
    expect(pinScale(13)).toBeGreaterThan(pinScale(11));
    expect(pinScale(5)).toBe(0.8);
  });
});

test("the English map lies over the standard map, up to GSI's last English zoom", () => {
  const ids = (s: ReturnType<typeof mapStyle>) => s.layers.map((l) => l.id);
  const en = mapStyle({ ...defaultMapSettings, base: "std" }, "en");
  expect(ids(en).indexOf("gsi-english")).toBe(ids(en).indexOf("gsi-base") + 1);
  expect(en.layers.find((l) => l.id === "gsi-english")?.maxzoom).toBe(englishMaxZoom + 1);
  expect(ids(mapStyle({ ...defaultMapSettings, base: "std" }, "ja"))).not.toContain("gsi-english");
  expect(ids(mapStyle({ ...defaultMapSettings, base: "photo" }, "en"))).not.toContain("gsi-english");
});

test("the course line is a colour GSI's maps do not use, and thickens as the map zooms in", () => {
  const [casing, line] = routeLineLayers("route", false);
  expect(line!.paint).toMatchObject({ "line-color": "#c2185b" });
  const stops = (l: typeof line) => ((l!.paint as { "line-width": unknown[] })["line-width"].slice(3) as number[]).filter((_, i) => i % 2 === 1);
  expect(stops(line)).toEqual([4, 6, 9]);
  for (const [i, w] of stops(casing).entries()) expect(w).toBeGreaterThan(stops(line)[i]!);
});
