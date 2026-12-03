import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from "maplibre-gl";
import { defaultMapSettings, type MapSettings } from "./map-settings";
import { GSI_DEM_SOURCE } from "./gsi-dem";

// Pure helpers for the trail map (WBS 3.2.1, 3.2.2). No DOM and no MapLibre runtime, so they
// are unit-tested. The map component (components/map/TrailMap.tsx) puts them together.

/** GSI (国土地理院) tile list: the credit must link here whenever tiles are loaded live. */
export const gsiTileListUrl = "https://maps.gsi.go.jp/development/ichiran.html";

/** Required credit for GSI tiles ("国土地理院" or "地理院タイル", linking to the tile list). */
export const gsiAttribution = `<a href="${gsiTileListUrl}" target="_blank" rel="noopener noreferrer">国土地理院（地理院タイル）</a>`;

/** Real tile ranges (checked on the GSI tile list): base map 5 to 18, relief 5 to 15, hillshade 2 to 16. */
export const zoomLimits = { min: 5, max: 18, reliefMax: 15, hillshadeMax: 16 } as const;

/** The GSI raster layer for a base map choice (the vector 「大きい文字」 map falls back to the standard tiles). */
export const baseRasterLayer = (base: keyof typeof baseTiles) => baseTiles[base].layer;

/** GSI's English map: the standard map with English names, for Japan as far as this zoom; closer in, GSI has only Japanese. */
export const englishMaxZoom = 11;

/** GSI's vector tiles (the data behind the 「大きい文字」 map), zoom 4 to 16. */
export const vectorTileUrl = "https://cyberjapandata.gsi.go.jp/xyz/experimental_bvmap/{z}/{x}/{y}.pbf";

export const gsiTileUrl = (layer: "std" | "pale" | "blank" | "seamlessphoto" | "relief" | "hillshademap" | "english" | "dem_png") =>
  `https://cyberjapandata.gsi.go.jp/xyz/${layer}/{z}/{x}/{y}.${layer === "seamlessphoto" ? "jpg" : "png"}`;

/** The GSI layer behind each base map choice, and the last zoom it has tiles for (beyond it the tiles are stretched). */
const baseTiles = {
  std: { layer: "std", maxzoom: 18 },
  pale: { layer: "pale", maxzoom: 18 },
  blank: { layer: "blank", maxzoom: 14 },
  photo: { layer: "seamlessphoto", maxzoom: 18 },
  // The vector map is drawn from its own style (lib/large-map-style.ts); this is only what the raster code falls back to.
  large: { layer: "std", maxzoom: 18 },
  paleShade: { layer: "pale", maxzoom: 18 },
} as const;

export interface Position {
  lat: number;
  lng: number;
}

/** [west, south, east, north] of the points, or null for none. MapLibre order is lng, lat. */
export function boundsOf(points: readonly Position[]): [[number, number], [number, number]] | null {
  if (points.length === 0) return null;
  const lngs = points.map((p) => p.lng);
  const lats = points.map((p) => p.lat);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
}

/** A GeoJSON LineString through the points, in MapLibre's lng, lat order. */
export interface LineFeature {
  type: "Feature";
  properties: Record<string, never>;
  geometry: { type: "LineString"; coordinates: [number, number][] };
}

export function lineFeature(points: readonly Position[]): LineFeature {
  return {
    type: "Feature",
    properties: {},
    geometry: { type: "LineString", coordinates: points.map((p): [number, number] => [p.lng, p.lat]) },
  };
}

/** OpenTopoMap (outdoor map: contours, trails, huts), free, from OpenStreetMap data; zoom 0 to 17. For the editor only: light use. */
export const topoTiles = ["a", "b", "c"].map((s) => `https://${s}.tile.opentopomap.org/{z}/{x}/{y}.png`);
export const topoAttribution =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors, SRTM | © <a href="https://opentopomap.org" target="_blank" rel="noopener noreferrer">OpenTopoMap</a> (CC-BY-SA)';

/** The base maps an editor can switch between while mapping, and the style layer behind each. */
export const editorBases = ["std", "pale", "photo", "topo"] as const;
export type EditorBase = (typeof editorBases)[number];
export const editorBaseLayerIds: Record<EditorBase, string> = { std: "gsi-base", pale: "base-pale", photo: "base-photo", topo: "base-topo" };

/** Which layer shows for a choice: its own, and none of the others. */
export function editorBaseVisibility(choice: EditorBase): Record<string, "visible" | "none"> {
  return Object.fromEntries(editorBases.map((b) => [editorBaseLayerIds[b], b === choice ? "visible" : "none"]));
}

/**
 * The mapping style: the standard GSI map plus the other base maps as hidden layers, so switching is just showing one
 * of them (see editorBaseVisibility). Visitors never get this style.
 */
export function editorStyle(): StyleSpecification {
  const style = mapStyle({ ...defaultMapSettings, base: "std" });
  const raster = (tiles: string[], maxzoom: number, attribution: string) => ({ type: "raster" as const, tiles, tileSize: 256, minzoom: zoomLimits.min, maxzoom, attribution });
  const layer = (id: string, source: string): LayerSpecification => ({ id, type: "raster", source, layout: { visibility: "none" } });
  const at = style.layers.findIndex((l) => l.id === "gsi-base") + 1;
  style.layers.splice(at, 0, layer("base-pale", "base-pale"), layer("base-photo", "base-photo"), layer("base-topo", "base-topo"));
  return {
    ...style,
    sources: {
      ...style.sources,
      "base-pale": raster([gsiTileUrl("pale")], 18, gsiAttribution),
      "base-photo": raster([gsiTileUrl("seamlessphoto")], 18, gsiAttribution),
      "base-topo": raster(topoTiles, 17, topoAttribution),
    },
  };
}

/** The id of the layer behind the visitor's terrain button (shown or hidden, never removed). */
export const terrainLayerId = "gsi-terrain";

/**
 * The layers the visitor's terrain button shows and hides: the shading (or relief) and the contour lines. Contours can only be
 * hidden on the vector maps (大きい文字, 淡色地図+陰影); GSI's raster pictures have them drawn in (2026-12-01, user).
 */
export const terrainToggleIds = (layers: readonly { id: string; "source-layer"?: string }[]) =>
  layers.filter((l) => l.id === terrainLayerId || l["source-layer"] === "contour").map((l) => l.id);

/** Shows or hides the terrain and the contours on a map whose style has loaded. */
export function showTerrain(map: { getStyle(): { layers?: readonly { id: string }[] } | undefined; setLayoutProperty(id: string, name: "visibility", value: "visible" | "none"): unknown }, on: boolean): void {
  for (const id of terrainToggleIds(map.getStyle()?.layers ?? [])) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
}

/** GSI's elevation tiles as a MapLibre source (lib/gsi-dem.ts): the hillshade and the 3D view share it. */
export const demSourceId = "gsi-dem";

/**
 * The hillshade, drawn by MapLibre from the elevation tiles (not GSI's grey hillshade pictures), so its colours and light
 * can be chosen in 管理 > 地図の見た目. Its strength follows the zoom (soft far out and up close, strongest around 10 to 14),
 * scaled by the terrain strength slider (0.5 = the curve as drawn). The light stays with the map when it turns.
 */
export function hillshadeLayer(id: string, settings: Pick<MapSettings, "terrainOpacity" | "shadeShadow" | "shadeHighlight" | "shadeAccent" | "shadeDirection">, visible: boolean): LayerSpecification {
  const k = settings.terrainOpacity / 0.5;
  const strength = ([[6, 0.08], [10, 0.22], [14, 0.2], [16, 0.08]] as const).flatMap(([z, v]) => [z, Math.round(v * k * 1000) / 1000]);
  return {
    id,
    type: "hillshade",
    source: demSourceId,
    minzoom: 6,
    layout: { visibility: visible ? "visible" : "none" },
    paint: {
      "hillshade-shadow-color": settings.shadeShadow,
      "hillshade-highlight-color": settings.shadeHighlight,
      "hillshade-accent-color": settings.shadeAccent,
      "hillshade-illumination-direction": settings.shadeDirection,
      "hillshade-illumination-anchor": "map",
      "hillshade-exaggeration": ["interpolate", ["linear"], ["zoom"], ...strength] as ExpressionSpecification,
    },
  };
}

/**
 * The base map: GSI tiles (standard, pale, blank or photo), plus the terrain overlay (hidden until the visitor
 * turns it on). Raster tiles only. The overlay's tiles stop at their own maximum zoom, so they
 * are stretched beyond it.
 */
export function mapStyle(settings: MapSettings = defaultMapSettings, locale = "ja", terrainOn = false): StyleSpecification {
  const paint = { ...(settings.saturation !== 0 ? { "raster-saturation": settings.saturation } : {}), ...(settings.contrast !== 0 ? { "raster-contrast": settings.contrast } : {}),
    // Keeps the darkest ink off black and the paper off pure white; tiles fade in quickly.
    "raster-brightness-min": 0.02,
    "raster-brightness-max": 0.96,
    "raster-fade-duration": 150,
  };
  // Over the two drawn maps: it is the standard map with other names, so it does not fit a photo or a blank map.
  const english = locale === "en" && (settings.base === "std" || settings.base === "pale");
  return {
    version: 8,
    sources: {
      "gsi-base": {
        type: "raster",
        tiles: [gsiTileUrl(baseTiles[settings.base].layer)],
        tileSize: 256,
        minzoom: zoomLimits.min,
        maxzoom: baseTiles[settings.base].maxzoom,
        attribution: gsiAttribution,
      },
      ...(english
        ? {
            "gsi-english": { type: "raster" as const, tiles: [gsiTileUrl("english")], tileSize: 256, minzoom: zoomLimits.min, maxzoom: englishMaxZoom, attribution: gsiAttribution },
          }
        : {}),
      // The terrain overlay's data: elevation tiles for the hillshade (MapLibre draws it), GSI's coloured pictures for relief.
      ...(settings.terrain === "hillshade"
        ? { [demSourceId]: { ...GSI_DEM_SOURCE, attribution: gsiAttribution } }
        : { "gsi-terrain": { type: "raster" as const, tiles: [gsiTileUrl("relief")], tileSize: 256, minzoom: zoomLimits.min, maxzoom: zoomLimits.reliefMax, attribution: gsiAttribution } }),
    },
    layers: [
      // A calm colour shows where tiles have not arrived yet (weak signal), instead of a hole.
      { id: "background", type: "background", paint: { "background-color": "#e6eef2" } },
      {
        id: "gsi-base",
        type: "raster",
        source: "gsi-base",
        // Calming the tiles: less colour and less contrast make the same map easier on the eyes (0 leaves them as drawn).
        paint,
      },
      ...(english ? [{ id: "gsi-english", type: "raster" as const, source: "gsi-english", maxzoom: englishMaxZoom + 1, paint }] : []),
      settings.terrain === "hillshade"
        ? hillshadeLayer(terrainLayerId, settings, terrainOn)
        : { id: terrainLayerId, type: "raster", source: "gsi-terrain", layout: { visibility: terrainOn ? "visible" : "none" }, paint: { "raster-opacity": settings.terrainOpacity } },
    ],
  };
}

/**
 * The route line: a wide casing under a coloured line so it stays visible on any tile colour.
 * Dashed while it is only straight segments between stops (an approximation), solid for a real path.
 */
/** The course line: deep magenta, thicker as the map zooms in (so it reads both in the overview and on the trail). */
export const ROUTE_LINE_COLOR = "#c2185b";
const ROUTE_LINE_WIDTH: ExpressionSpecification = ["interpolate", ["linear"], ["zoom"], 10, 4, 14, 6, 17, 9];
const ROUTE_CASING_WIDTH: ExpressionSpecification = ["interpolate", ["linear"], ["zoom"], 10, 8, 14, 11, 17, 15];

export function routeLineLayers(sourceId: string, approximate: boolean): LayerSpecification[] {
  return [
    {
      id: `${sourceId}-casing`,
      type: "line",
      source: sourceId,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#ffffff", "line-width": ROUTE_CASING_WIDTH, "line-opacity": 1 },
    },
    {
      id: `${sourceId}-line`,
      type: "line",
      source: sourceId,
      layout: { "line-cap": approximate ? "butt" : "round", "line-join": "round" },
      paint: {
        // Fixed colours on purpose: the map tiles do not change with the app theme, so the line must read on them in both
        // themes. Deep magenta, a colour GSI's maps do not use (the orange line used to vanish among GSI's orange and yellow
        // roads, 2026-11-16), the classic colour of a walking route on paper maps, over a white casing.
        "line-color": ROUTE_LINE_COLOR,
        "line-width": ROUTE_LINE_WIDTH,
        ...(approximate ? { "line-dasharray": [2, 1.4] } : {}),
      },
    },
  ];
}

/**
 * Side trips (寄り道): a thin, blue, dashed line apart from the route's own, so a visitor can tell "a detour you may take"
 * from the way itself. Its source holds one LineString feature for each side trip.
 */
export function sideLineLayers(sourceId: string): LayerSpecification[] {
  return [
    { id: `${sourceId}-casing`, type: "line", source: sourceId, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 4.5, "line-opacity": 0.8 } },
    { id: `${sourceId}-line`, type: "line", source: sourceId, layout: { "line-cap": "butt", "line-join": "round" }, paint: { "line-color": "#1e50a2" /* ruri (light: the map stays light) */, "line-width": 2.5, "line-dasharray": [2, 1.5] } },
  ];
}

export function sideLineCollection(lines: readonly (readonly Position[])[]): { type: "FeatureCollection"; features: LineFeature[] } {
  return { type: "FeatureCollection", features: lines.filter((l) => l.length >= 2).map(lineFeature) };
}

/**
 * How big the numbered pins are at a zoom, as a share of their full size: full from zoom 15 (walking), down to just over half
 * when the whole course is in view, so they do not cover the map when zoomed out.
 */
export const pinScale = (zoom: number): number => Math.min(1, Math.max(0.8, 0.8 + (zoom - 12) * 0.1));

/** Below this zoom the pins are small: their number chips are hidden (the picture still says what the place is). */
export const PIN_NUMBER_MIN_ZOOM = 13;

export type MarkerKind = "neutral" | "todo" | "next" | "stamped";

/** Which marker shape a stop gets. Signed out (stamped === null) is always neutral. */
export function markerKind(stamped: boolean | null, isNext: boolean): MarkerKind {
  if (stamped === null) return "neutral";
  if (stamped) return "stamped";
  return isNext ? "next" : "todo";
}

/** The first stop not yet stamped, for the "next" ring. null when signed out or all are stamped. */
export function nextStopId(all: readonly { id: string; stamped: boolean | null; noStamp?: boolean }[]): string | null {
  // A place without a stamp is never "next to stamp", and its missing state is not "signed out".
  const stops = all.filter((s) => !s.noStamp);
  if (stops.some((s) => s.stamped === null)) return null;
  return stops.find((s) => s.stamped === false)?.id ?? null;
}

/** The stamp areas are drawn from this zoom (further out a circle is a few pixels). */
const STAMPS_ZOOM = 14;

/** The stamp areas (lib/map-screen.ts stampAreas), the same on the big map and a course page's. Add them under the paths. */
export function stampAreaLayers(sourceId: string): LayerSpecification[] {
  return [
    { id: `${sourceId}-fill`, type: "fill", source: sourceId, minzoom: STAMPS_ZOOM, paint: { "fill-color": ["case", ["get", "stamped"], "#5c5c5c" /* grey: already stamped */, "#cc6256" /* brand (light: the map stays light) */], "fill-opacity": 0.12 } },
    { id: `${sourceId}-line`, type: "line", source: sourceId, minzoom: STAMPS_ZOOM, filter: ["!", ["get", "stamped"]], paint: { "line-color": "#8e2a21" /* accent (light: the map stays light) */, "line-width": 1.5, "line-opacity": 0.7 } },
    // Its own layer: a dash pattern cannot vary by feature, and the dashes say "stamped" without relying on colour.
    { id: `${sourceId}-line-stamped`, type: "line", source: sourceId, minzoom: STAMPS_ZOOM, filter: ["get", "stamped"], paint: { "line-color": "#5c5c5c", "line-width": 2, "line-dasharray": [3, 2] } },
  ];
}
