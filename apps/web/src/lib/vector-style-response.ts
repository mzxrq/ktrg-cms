import { NextResponse, type NextRequest } from "next/server";
import type { StyleSpecification } from "maplibre-gl";
import std from "@/lib/map-style/gsi-std.json";
import { applyEntries, type Entry, type StdLayer } from "@/lib/gsi-large-style";
import { composeLargeStyle } from "@/lib/large-map-style";
import { sanitizeMapSettings, terrainLayers } from "@/lib/map-settings";

/**
 * A vector base map's style (lib/large-map-style.ts): GSI's style with an editor file's changes (`entries`) and the choices
 * the address carries. The same for every visitor except for those choices, so it is cached for five minutes. Anything
 * unknown in the address falls back to the defaults. `shade`: the hillshade is always drawn (淡色地図+陰影).
 */
export function vectorStyleResponse(request: NextRequest, entries: Entry[], shade: boolean) {
  const q = request.nextUrl.searchParams;
  const terrain = terrainLayers.find((t) => t === q.get("terrain")) ?? "hillshade";
  const opacity = Number(q.get("opacity"));
  // Sizes from the address, kept inside the range the settings allow; anything else means as the style says.
  const scale = (name: string) => {
    const n = Number(q.get(name));
    return Number.isFinite(n) && q.has(name) ? Math.min(2, Math.max(0.8, n)) : 1;
  };
  // The hillshade's colours and light, checked the same way as the saved settings.
  const look = sanitizeMapSettings({ shadeShadow: `#${q.get("sh") ?? ""}`, shadeHighlight: `#${q.get("hl") ?? ""}`, shadeAccent: `#${q.get("ac") ?? ""}`, shadeDirection: q.has("dir") ? Number(q.get("dir")) : undefined });
  const base = applyEntries(std as unknown as { layers: StdLayer[] }, entries).style;
  const style = composeLargeStyle(base as unknown as StyleSpecification, {
    origin: request.nextUrl.origin,
    terrain,
    terrainOpacity: Number.isFinite(opacity) ? Math.min(0.8, Math.max(0.2, opacity)) : 0.5,
    terrainOn: q.get("on") === "1",
    labelScale: scale("ls"),
    iconScale: scale("is"),
    lineScale: scale("ws"),
    shade,
    shadeShadow: look.shadeShadow,
    shadeHighlight: look.shadeHighlight,
    shadeAccent: look.shadeAccent,
    shadeDirection: look.shadeDirection,
  });
  return NextResponse.json(style, { headers: { "Cache-Control": "public, max-age=300" } });
}
