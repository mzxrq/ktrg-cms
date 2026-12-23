"use client";

import Link from "next/link";
import { useLingui } from "@lingui/react/macro";
import { ChevronIcon } from "@/components/icons";
import { useCategoryNames, useDistanceText } from "@/components/map/PlacesPanel";
import { PlaceThumb } from "@/components/places/PlaceThumb";
import type { PlaceCategory } from "@/lib/places";

export interface Nearby {
  id: string;
  name: string;
  nameLang: "ja" | "en";
  category: PlaceCategory;
  icon?: string | null;
  photoUrl: string | null;
  meters: number;
}

/** What is around a place: toilets, shops, vending machines ..., nearest first, each with its straight-line distance. */
export function NearbyPlaces({ places }: { places: Nearby[] }) {
  const { t } = useLingui();
  const category = useCategoryNames();
  const distance = useDistanceText();
  return (
    <ul aria-label={t`周辺の施設`} className="flex flex-col">
      {places.map((p) => (
        <li key={p.id} data-place={p.id} className="border-t border-line/30 first:border-t-0">
          <Link href={`/places/${p.id}`} className="flex items-center justify-between gap-3 py-3 no-underline">
            <PlaceThumb place={p} />
            <span className="min-w-0 flex-1">
              <span lang={p.nameLang} className="block text-lg font-bold leading-snug">
                {p.name}
              </span>
              <span className="flex flex-wrap gap-x-3 text-base text-muted">
                <span>{category[p.category]}</span>
                <span className="tabular-nums text-ink">{distance(p.meters)}</span>
              </span>
            </span>
            <ChevronIcon />
          </Link>
        </li>
      ))}
    </ul>
  );
}
