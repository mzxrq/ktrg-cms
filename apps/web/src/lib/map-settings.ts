// How the trail map looks. One setting set, shared by every map and every visitor: an admin chooses it in
// 管理 > 地図の見た目 (kept in the database, read from the API), and the built-in default below applies until then.
// Pure functions, unit-tested.

/**
 * Base map (all GSI tiles): standard (colour, roads, names), pale (the same, quieter and lighter), blank (coastlines and
 * boundaries only), photo (aerial photographs) or large (vector map with bigger text; not raster, so the calming
 * adjustments below do not apply to it).
 */
export const baseLayers = ["std", "pale", "blank", "photo", "large", "paleShade"] as const;
/** The bases drawn from GSI's vector tiles with a style of their own (lib/large-map-style.ts): large, and paleShade (淡色地図+陰影, always shaded). */
export const vectorBases = ["large", "paleShade"] as const;
export const isVectorBase = (base: BaseLayer): base is (typeof vectorBases)[number] => (vectorBases as readonly string[]).includes(base);
/**
 * What the visitor's "terrain" button adds on top:
 * hillshade = soft light-and-shadow that shows the shape of the mountains (no colour change);
 * relief = GSI's 色別標高図: a colour for each height (green low, brown high), which tints the map.
 */
export const terrainLayers = ["hillshade", "relief"] as const;

export type BaseLayer = (typeof baseLayers)[number];
export type TerrainLayer = (typeof terrainLayers)[number];

export interface MapSettings {
  base: BaseLayer;
  terrain: TerrainLayer;
  /** How strong the terrain overlay is, 0.2 to 0.8. */
  terrainOpacity: number;
  /** Colour strength of the base tiles, -1 (grey) to 0.5 (vivid); 0 leaves them as GSI draws them. */
  saturation: number;
  /** Contrast of the base tiles, -0.5 (flat) to 0.5 (hard); 0 leaves them as they are. */
  contrast: number;
  /** The vector map only: names, icons and lines drawn this many times the size its style gives (0.8 to 2; 1 = as is). */
  labelScale: number;
  iconScale: number;
  lineScale: number;
  /** The map page only: hills raised from GSI's elevation tiles under the tilted view (more downloads, so off by default). */
  terrain3d: boolean;
  /** The hillshade, drawn from GSI's elevation tiles: its shadow and lit-side colours (#rrggbb) and where the light comes from (degrees, 0 = north). */
  shadeShadow: string;
  shadeHighlight: string;
  /** The colour MapLibre adds on steep ground (cliffs, gorges), to make it stand out. */
  shadeAccent: string;
  shadeDirection: number;
}

/** The look until an admin chooses one: the quieter pale map, calmed further (2026-11-16, user: GSI's tiles read too bright and colourful). */
export const defaultMapSettings: MapSettings = {
  base: "pale",
  terrain: "hillshade",
  terrainOpacity: 0.5,
  saturation: 0.05,
  contrast: 0.12,
  labelScale: 1,
  iconScale: 1,
  lineScale: 1,
  terrain3d: false,
  // Soft green shadows and an olive lit side (2026-12-03, user); light from the north-west.
  shadeShadow: "#95bf8d",
  shadeHighlight: "#a8be76",
  shadeAccent: "#95bf8d",
  shadeDirection: 315,
};

const HEX = /^#[0-9a-f]{6}$/i;
const hex = (value: unknown, fallback: string) => (typeof value === "string" && HEX.test(value) ? value.toLowerCase() : fallback);

const pick = <T extends string>(allowed: readonly T[], value: unknown, fallback: T): T =>
  typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;

const clamp = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value * 100) / 100)) : fallback;

/** Anything unknown or out of range falls back to the default, field by field. */
export function sanitizeMapSettings(value: unknown): MapSettings {
  const v = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  return {
    base: pick(baseLayers, v.base, defaultMapSettings.base),
    terrain: pick(terrainLayers, v.terrain, defaultMapSettings.terrain),
    terrainOpacity: clamp(v.terrainOpacity, 0.2, 0.8, defaultMapSettings.terrainOpacity),
    saturation: clamp(v.saturation, -1, 0.5, defaultMapSettings.saturation),
    contrast: clamp(v.contrast, -0.5, 0.5, defaultMapSettings.contrast),
    labelScale: clamp(v.labelScale, 0.8, 2, defaultMapSettings.labelScale),
    iconScale: clamp(v.iconScale, 0.8, 2, defaultMapSettings.iconScale),
    lineScale: clamp(v.lineScale, 0.8, 2, defaultMapSettings.lineScale),
    terrain3d: v.terrain3d === true,
    shadeShadow: hex(v.shadeShadow, defaultMapSettings.shadeShadow),
    shadeHighlight: hex(v.shadeHighlight, defaultMapSettings.shadeHighlight),
    shadeAccent: hex(v.shadeAccent, defaultMapSettings.shadeAccent),
    shadeDirection: Math.round(clamp(v.shadeDirection, 0, 359, defaultMapSettings.shadeDirection)),
  };
}
