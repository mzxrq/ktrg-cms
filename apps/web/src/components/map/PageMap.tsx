import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { ReactNode } from "react";
import { TrailMapLoader } from "@/components/map/TrailMapLoader";
import { buildStops, STUCK_MAP, TWO_COLUMNS } from "@/components/RouteView";
import { WideOnly } from "@/components/WideOnly";
import type { RouteDetail } from "@/lib/content";
import type { MapPlace } from "@/lib/places";
import { getMapSettings } from "@/lib/site-settings";

/**
 * The page of one stop or place: its words, and on a desktop its course's map beside them with this one marked. A phone has
 * 地図で見る instead. `here` null: no checked position, so no map.
 */
export async function BesideMap({ here, route, places, i18n, children }: { here: string | null; route: RouteDetail | null; places: MapPlace[]; i18n: I18n; children: ReactNode }) {
  const settings = await getMapSettings();
  const stops = route ? buildStops(route, i18n.locale, (id) => `/spots/${id}`, { stamped: i18n._(msg`スタンプ済み`), closed: i18n._(msg`閉鎖中`), start: i18n._(msg`スタート`), goal: i18n._(msg`ゴール`) }) : [];
  return (
    <div className="wide:@container">
      <div className={here ? TWO_COLUMNS : ""}>
        <div className="mx-auto w-full min-w-0 max-w-3xl">{children}</div>
        {here ? (
          <WideOnly>
            <div className={`hidden ${STUCK_MAP}`}>
              <div className="min-h-0 flex-1">
                <TrailMapLoader here={here} stops={stops} line={route?.line ?? null} sideLines={route?.sideLines?.map((s) => s.line)} places={places} draft={route?.spots.some((s) => s.position && !s.position.verified) ?? false} settings={settings} placesFirst placesOnly={!route} lineElevations={route?.lineElevations} />
              </div>
            </div>
          </WideOnly>
        ) : null}
      </div>
    </div>
  );
}
