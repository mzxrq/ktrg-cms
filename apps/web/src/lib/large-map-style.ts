import type { LayerSpecification, SourceSpecification, StyleSpecification } from "maplibre-gl";
import { defaultMapSettings, isVectorBase, type MapSettings } from "./map-settings";
import { demSourceId, hillshadeLayer, mapStyle, terrainLayerId } from "./map";

// The vector base maps (「大きい文字」, 「淡色地図+陰影」) are GSI's vector style with the changes from a GSI style-editor file
// (lib/gsi-large-style.ts builds them). A vector style is too big to write out in code like the raster ones, so the browser
// asks the server for it (app/map-style/large, app/map-style/pale-shade) by an address that carries the map settings.

export const largeStylePath = "/map-style/large";
export const paleShadeStylePath = "/map-style/pale-shade";

type StyleUrlSettings = Pick<MapSettings, "terrain" | "terrainOpacity" | "labelScale" | "iconScale" | "lineScale" | "shadeShadow" | "shadeHighlight" | "shadeAccent" | "shadeDirection"> & { base?: MapSettings["base"] };

/** The address a map loads its style from. `terrainOn` is only for the settings preview, where the terrain can be shown at once. */
export function largeStyleUrl(settings: StyleUrlSettings, terrainOn = false): string {
  const paleShade = settings.base === "paleShade";
  const q = new URLSearchParams({ terrain: settings.terrain, opacity: String(settings.terrainOpacity) });
  // Only what differs from the defaults, so the common address stays short and shared. The size sliders are 大きい文字's own.
  if (!paleShade && settings.labelScale !== 1) q.set("ls", String(settings.labelScale));
  if (!paleShade && settings.iconScale !== 1) q.set("is", String(settings.iconScale));
  if (!paleShade && settings.lineScale !== 1) q.set("ws", String(settings.lineScale));
  if (settings.shadeShadow !== defaultMapSettings.shadeShadow) q.set("sh", settings.shadeShadow.slice(1));
  if (settings.shadeHighlight !== defaultMapSettings.shadeHighlight) q.set("hl", settings.shadeHighlight.slice(1));
  if (settings.shadeAccent !== defaultMapSettings.shadeAccent) q.set("ac", settings.shadeAccent.slice(1));
  if (settings.shadeDirection !== defaultMapSettings.shadeDirection) q.set("dir", String(settings.shadeDirection));
  if (terrainOn) q.set("on", "1");
  return `${paleShade ? paleShadeStylePath : largeStylePath}?${q}`;
}

/**
 * GSI's style has no background layer, so land with no fill is see-through and the page shows behind it: black in dark mode.
 * A fixed colour, never a theme token: the map looks the same in both themes.
 */
const LAND_COLOUR = "#fcfaf5";

/**
 * The style a visitor's map starts with: a raster style as an object, a vector one as an address. The terrain is shown from
 * the start, in the style itself: switching it on after the map loads raced the tiles and was skipped (2026-12-02).
 */
export function mapStyleSource(settings: MapSettings = defaultMapSettings, locale = "ja"): StyleSpecification | string {
  return isVectorBase(settings.base) ? largeStyleUrl(settings, true) : mapStyle(settings, locale, true);
}

/** The id of 淡色地図+陰影's own hillshade, always shown (the terrain button's layer stays separate). */
export const shadeLayerId = "gsi-shade";

/**
 * GSI's vector style with our sprite and the terrain overlay (hidden until the visitor turns it on) under the labels.
 * `shade`: also the hillshade, always shown (淡色地図+陰影).
 */
export function composeLargeStyle(
  base: StyleSpecification,
  opts: { origin: string; terrain: MapSettings["terrain"]; terrainOpacity: number; terrainOn: boolean; labelScale?: number; iconScale?: number; lineScale?: number; shade?: boolean } & Partial<Pick<MapSettings, "shadeShadow" | "shadeHighlight" | "shadeAccent" | "shadeDirection">>,
): StyleSpecification {
  const look = { ...defaultMapSettings, ...Object.fromEntries(Object.entries(opts).filter(([, v]) => v !== undefined)), terrain: opts.terrain, terrainOpacity: opts.terrainOpacity } as MapSettings;
  const raster = mapStyle(look);
  const terrainLayer = raster.layers.find((l) => l.id === terrainLayerId) as LayerSpecification & { source: string };
  const terrainSource = terrainLayer ? raster.sources[terrainLayer.source] : undefined;
  if (!terrainSource || !terrainLayer) throw new Error("terrain layer missing");
  const layers = scaleLayers(base.layers, opts.labelScale ?? 1, opts.iconScale ?? 1, opts.lineScale ?? 1);
  // Under the first label or symbol, so names stay readable on the shading.
  const at = layers.findIndex((l) => l.type === "symbol");
  const under = [
    // With the hillshade as the terrain layer, that one is the base's shading (the 地形 button turns it off, with no second
    // shade on top); with relief, the base keeps its own hillshade under it.
    ...(opts.shade && opts.terrain === "relief" ? [hillshadeLayer(shadeLayerId, look, true)] : []),
    { ...terrainLayer, layout: { visibility: opts.terrainOn ? "visible" : "none" } } as LayerSpecification,
  ];
  layers.splice(at === -1 ? layers.length : at, 0, ...under);
  // The shade needs the elevation tiles even when the terrain button shows relief.
  const shadeSource: Record<string, SourceSpecification> = opts.shade ? { [demSourceId]: mapStyle({ ...look, terrain: "hillshade" }).sources[demSourceId]! } : {};
  return {
    ...base,
    sprite: `${opts.origin}/map-style/sprite/std`,
    sources: { ...base.sources, ...shadeSource, [terrainLayer.source]: terrainSource },
    layers: [{ id: "land", type: "background", paint: { "background-color": LAND_COLOUR } }, ...layers],
  };
}

type Json = unknown;

/**
 * A size multiplied by `k`. A number, the outputs of a zoom interpolation or step, and the stops of the older style form are
 * scaled where they stand (a zoom expression must stay at the top, so it cannot be wrapped); any other expression is wrapped.
 */
export function scaleSize(v: Json, k: number): Json {
  if (typeof v === "number") return Math.round(v * k * 1000) / 1000;
  if (Array.isArray(v)) {
    if (v[0] === "interpolate" || v[0] === "interpolate-hcl" || v[0] === "interpolate-lab") return v.map((x, i) => (i >= 4 && i % 2 === 0 ? scaleSize(x, k) : x)); // [name, kind, input, z1, v1, z2, v2, ...]
    if (v[0] === "step") return v.map((x, i) => (i >= 2 && i % 2 === 0 ? scaleSize(x, k) : x)); // [name, input, v0, z1, v1, ...]
    return ["*", k, v];
  }
  if (typeof v === "object" && v !== null && Array.isArray((v as { stops?: unknown }).stops)) {
    return { ...v, stops: (v as { stops: Array<[number, Json]> }).stops.map(([z, value]) => [z, scaleSize(value, k)]) };
  }
  return v;
}

/** Names, icons and lines drawn larger or smaller. A scale of 1 leaves a layer exactly as it is. */
export function scaleLayers(layers: LayerSpecification[], label: number, icon: number, line: number): LayerSpecification[] {
  return layers.map((l) => {
    const layout = (l.layout ?? {}) as Record<string, Json>;
    const paint = (l.paint ?? {}) as Record<string, Json>;
    if (l.type === "symbol" && (label !== 1 || icon !== 1)) {
      const next = { ...layout };
      if (label !== 1 && next["text-size"] !== undefined) next["text-size"] = scaleSize(next["text-size"], label);
      if (icon !== 1 && next["icon-size"] !== undefined) next["icon-size"] = scaleSize(next["icon-size"], icon);
      return { ...l, layout: next } as LayerSpecification;
    }
    if (l.type === "line" && line !== 1 && paint["line-width"] !== undefined) return { ...l, paint: { ...paint, "line-width": scaleSize(paint["line-width"], line) } } as LayerSpecification;
    return l;
  });
}
