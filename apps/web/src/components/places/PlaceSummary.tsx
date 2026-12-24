"use client";

import Link from "next/link";
import { useLingui } from "@lingui/react/macro";
import { buttonStyle } from "@/components/button";
import { MapIcon, PhoneIcon, RouteIcon } from "@/components/icons";
import { useCategoryNames, useStatusNames } from "@/components/map/PlacesPanel";
import type { PlaceFactsData } from "@/components/PlaceFacts";
import { directionsTo } from "@/lib/navigation/transit-links";
import type { Coord } from "@/lib/places";
import { Hours } from "./Hours";

/** What a visitor asks of a shop or a toilet first: is it open, and how to get there or call. */
export function PlaceSummary({ place, at, mapHref }: { place: PlaceFactsData; at: Coord; mapHref: string }) {
  const { t } = useLingui();
  const category = useCategoryNames();
  const status = useStatusNames();
  const checked = place.checked;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1 text-lg">
        <p className="text-muted">{category[place.category]}</p>
        <p>
          <span className="font-bold">{status[place.status]}</span>
          {checked ? <span className="text-muted">{t`（${checked}確認）`}</span> : null}
        </p>
      </div>
      {place.hours || place.closedDays ? (
        <dl className="flex flex-col gap-3 border-l-4 border-brand pl-4">
          {place.hours ? (
            <div>
              <dt className="text-base text-muted">{t`営業時間`}</dt>
              <dd className="text-xl font-bold leading-relaxed tabular-nums">
                <Hours text={place.hours} />
              </dd>
            </div>
          ) : null}
          {place.closedDays ? (
            <div>
              <dt className="text-base text-muted">{t`休業日`}</dt>
              <dd className="text-xl font-bold">{place.closedDays}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      <div className="flex flex-col gap-3">
        <a href={directionsTo(at)} target="_blank" rel="noopener noreferrer" className={buttonStyle("primary", "lg", "flex")}>
          <RouteIcon />
          {t`経路を調べる`}
          <span aria-hidden="true"> ↗</span>
          <span className="sr-only">{t`（外部サイトを新しいタブで開きます）`}</span>
        </a>
        <div className="flex flex-wrap gap-3 empty:hidden">
          {place.phone ? (
            <a href={`tel:${place.phone.replace(/[^\d+]/g, "")}`} className={buttonStyle("secondary", "lg", "flex flex-1 whitespace-nowrap px-2!")}>
              <PhoneIcon />
              {t`電話する`}
            </a>
          ) : null}
          {/* Beside a map already on a desktop. */}
          <Link href={mapHref} className={buttonStyle("secondary", "lg", "flex flex-1 whitespace-nowrap px-2! @4xl:hidden")}>
            <MapIcon />
            {t`地図で見る`}
          </Link>
        </div>
      </div>
    </div>
  );
}
