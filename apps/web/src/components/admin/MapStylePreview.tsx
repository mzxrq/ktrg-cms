"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import type { Map as MapLibreMap, StyleSpecification } from "maplibre-gl";
import { applyEntries, type Entry, type StdLayer } from "@/lib/gsi-large-style";
import { composeLargeStyle, largeStyleUrl, mapStyleSource } from "@/lib/large-map-style";
import { terrainLayerId, zoomLimits } from "@/lib/map";
import { registerGsiDem } from "@/lib/gsi-dem";
import type { MapSettings } from "@/lib/map-settings";

// A map the admin can move around, drawn with the style being chosen. The terrain shading is off, as it is for a visitor
// until they press "terrain"; a switch turns it on so its strength can be judged too. Nothing is saved here.

// The vector style is an address; it carries the terrain switch itself.
const withTerrain = (settings: MapSettings, on: boolean): StyleSpecification | string => {
  const style = mapStyleSource(settings);
  if (typeof style === "string") return largeStyleUrl(settings, on);
  return { ...style, layers: style.layers.map((l) => (l.id === terrainLayerId ? { ...l, layout: { ...l.layout, visibility: on ? ("visible" as const) : ("none" as const) } } : l)) };
};

export function MapStylePreview({ settings, entries = null }: { settings: MapSettings; entries?: Entry[] | null }) {
  const { t } = useLingui();
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const first = useRef(settings);
  const [failed, setFailed] = useState(false);
  const [terrain, setTerrain] = useState(true); // as visitors first see it (terrain on, 2026-12-01)
  const terrainRef = useRef(true);

  useEffect(() => {
    let cancelled = false;
    let map: MapLibreMap | undefined;
    (async () => {
      try {
        const ml = await import("maplibre-gl");
        if (cancelled || !container.current) return;
        ml.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
        registerGsiDem(ml); // the hillshade is drawn from the elevation tiles
        map = new ml.Map({
          container: container.current,
          style: withTerrain(first.current, terrainRef.current),
          center: [135.68, 34.42], // around Mt Kongō, where the mountains and the villages both show
          zoom: 11,
          minZoom: zoomLimits.min,
          maxZoom: zoomLimits.max,
          dragRotate: false,
          pitchWithRotate: false,
          attributionControl: { compact: false },
        });
        map.touchZoomRotate.disableRotation();
        map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
        map.on("error", () => {});
        mapRef.current = map;
      } catch {
        if (!cancelled) setFailed(true); // no WebGL: the choices still work, only the preview is missing
      }
    })();
    return () => {
      cancelled = true;
      map?.remove(); // CLAUDE.md: the map is always removed on unmount
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    terrainRef.current = terrain;
    // Waits for the slider to rest: the vector style is large and each change loads it again.
    let alive = true;
    const timer = setTimeout(async () => {
      // A file that is not applied yet is laid over GSI's style here in the browser (the style is loaded only in the admin).
      if (settings.base === "large" && entries) {
        const { default: std } = await import("@/lib/map-style/gsi-std.json");
        const base = applyEntries(std as unknown as { layers: StdLayer[] }, entries).style;
        if (alive) mapRef.current?.setStyle(composeLargeStyle(base as never, { origin: location.origin, terrain: settings.terrain, terrainOpacity: settings.terrainOpacity, terrainOn: terrain, labelScale: settings.labelScale, iconScale: settings.iconScale, lineScale: settings.lineScale, shadeShadow: settings.shadeShadow, shadeHighlight: settings.shadeHighlight, shadeAccent: settings.shadeAccent, shadeDirection: settings.shadeDirection }));
      } else if (alive) mapRef.current?.setStyle(withTerrain(settings, terrain));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [settings, terrain, entries]);

  return failed ? (
    <p className="rounded-xl bg-surface p-4 text-lg">{t`この端末では地図のプレビューを表示できません。`}</p>
  ) : (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-3 text-lg">
        <input type="checkbox" checked={terrain} onChange={(e) => setTerrain(e.target.checked)} className="size-6" />
        {t`「地形」ボタンを押した状態で見る`}
      </label>
      <div ref={container} role="region" aria-label={t`地図プレビュー`} className="h-[26rem] w-full overflow-hidden rounded-2xl bg-surface lg:h-[calc(100dvh-12rem)] lg:min-h-[26rem]" />
    </div>
  );
}
