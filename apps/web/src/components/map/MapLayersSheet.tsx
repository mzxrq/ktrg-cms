"use client";

import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";
import { buttonStyle } from "@/components/button";
import { CloseIcon, LayersIcon, ShopIcon } from "@/components/icons";
import { gsiTileUrl } from "@/lib/map";
import type { BaseLayer } from "@/lib/map-settings";

/** The bases a visitor may choose (白地図 left out: coastlines only, of no use on a walk). */
export const VISITOR_BASES = ["pale", "std", "photo", "large", "paleShade"] as const satisfies readonly BaseLayer[];

// One real tile of the Katsuragi ridge (zoom 12) in each style: the picture is the map the visitor will get.
const TILE = { z: "12", x: "3591", y: "1630" };
const tile = (layer: Parameters<typeof gsiTileUrl>[0]) => gsiTileUrl(layer).replace("{z}", TILE.z).replace("{x}", TILE.x).replace("{y}", TILE.y);
const THUMB: Record<(typeof VISITOR_BASES)[number], string[]> = {
  pale: [tile("pale")],
  std: [tile("std")],
  photo: [tile("seamlessphoto")],
  // The large-text map is drawn from the standard map's data.
  large: [tile("std")],
  paleShade: [tile("pale"), tile("hillshademap")],
};

export interface LayerRow {
  key: string;
  name: string;
  icon: ReactNode;
  on: boolean;
  flip: () => void;
}

/**
 * A phone's layers button and the sheet it opens (2026-12-04, user: "like Google Maps", without its look): which map to draw
 * (the visitor's own choice, kept on this device) and what to draw on it (terrain, the place groups, side trips). A <dialog>,
 * so Esc and Android's back close it and the page behind is inert; it slides up from the bottom like the navigation's sheet.
 */
export function MapLayersSheet({ base, adminBase, onBase, rows, placesHref }: { base: BaseLayer; adminBase: BaseLayer; onBase: (b: BaseLayer) => void; rows: LayerRow[]; /** The list of shops and facilities, said in words here: on the map it is an icon alone. */ placesHref: string }) {
  const { t } = useLingui();
  const dialog = useRef<HTMLDialogElement>(null);
  const names: Record<(typeof VISITOR_BASES)[number], string> = { pale: t`淡色`, std: t`標準`, photo: t`写真`, large: t`大きい文字`, paleShade: t`淡色地図+陰影` };
  // The site's own choice first, marked, so a visitor can always go back to it.
  const bases = [...VISITOR_BASES].sort((a, b) => Number(b === adminBase) - Number(a === adminBase));
  // On: a 2 px outline in the deeper brand red (brand-strong: 3:1 on the page, contrast.test.ts) and a bold name; off: a hairline.
  const tileClass = (on: boolean, size: string) => `relative block ${size} overflow-hidden rounded-xl ${on ? "ring-2 ring-brand-strong" : "ring-1 ring-line"}`;

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        aria-haspopup="dialog"
        aria-label={t`レイヤー`}
        title={t`レイヤー`}
        className="tap-target inline-flex items-center justify-center rounded-full border border-ink bg-paper text-ink shadow-md hover:bg-surface wide:hidden"
      >
        <LayersIcon size={24} />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="map-layers-title"
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        className="nav-sheet mx-0 mb-0 mt-auto max-h-[85dvh] w-full max-w-none flex-col overflow-hidden rounded-t-3xl bg-paper text-ink backdrop:bg-black/50 open:flex"
      >
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
          <h2 id="map-layers-title" className="text-xl font-bold">
            {t`地図の種類`}
          </h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label={t`閉じる`} className="tap-target inline-flex items-center justify-center rounded-full bg-surface hover:bg-line/40">
            <CloseIcon />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
          {/* Which map: a row that slides sideways when it does not fit. */}
          <ul className="flex justify-center-safe gap-4 overflow-x-auto px-5 pb-4 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {bases.map((b) => (
              <li key={b} className="shrink-0">
                <button type="button" aria-pressed={b === base} onClick={() => onBase(b)} className="flex w-24 flex-col items-center gap-1.5 py-1 text-center">
                  <span className={tileClass(b === base, "size-16")}>
                    {THUMB[b].map((src, i) => (
                      // eslint-disable-next-line @next/next/no-img-element -- a 256 px GSI tile, shown as it is; nothing to optimise
                      <img key={src} src={src} alt="" loading="lazy" className={`absolute inset-0 size-full object-cover ${i > 0 ? "mix-blend-multiply" : ""}`} />
                    ))}
                    {b === "large" ? <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center font-serif text-3xl font-bold text-ink [text-shadow:0_0_6px_#fff]">字</span> : null}
                  </span>
                  <span className={`text-base leading-tight ${b === base ? "font-bold" : ""}`}>{names[b]}</span>
                  {b === adminBase ? <span className="text-base leading-none text-muted">{t`おすすめ`}</span> : null}
                </button>
              </li>
            ))}
          </ul>

          <h2 className="border-t border-line/40 px-5 pb-2 pt-4 text-xl font-bold">{t`地図の詳細`}</h2>
          {/* What on it: a grid of tiles, each on or off. */}
          <ul className="mx-auto grid max-w-xl grid-cols-4 gap-x-1 gap-y-3 px-3">
            {rows.map((row) => (
              <li key={row.key}>
                <button type="button" role="switch" aria-checked={row.on} onClick={row.flip} className="flex w-full flex-col items-center gap-1.5 py-1 text-center">
                  <span className={`${tileClass(row.on, "size-14")} flex items-center justify-center bg-surface [&_svg]:size-7`}>{row.icon}</span>
                  <span className={`text-base leading-tight ${row.on ? "font-bold" : ""}`}>{row.name}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mx-auto max-w-xl px-5 pt-4">
            <Link href={placesHref} className={buttonStyle("secondary", "md", "flex")}>
              <ShopIcon />
              {t`店舗・施設を一覧で見る`}
            </Link>
          </div>
        </div>
      </dialog>
    </>
  );
}
