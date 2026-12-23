import type { Metadata } from "next";
import { msg } from "@lingui/core/macro";
import { MapScreen } from "@/components/map/MapScreen";
import { listPlaces, listRoutes } from "@/lib/content";
import { askedGroup } from "@/lib/map-layers";
import { mapRoutes, placePoint } from "@/lib/map-routes";
import { getMapSettings } from "@/lib/site-settings";
import { isStampMock } from "@/lib/stamp-flow";
import { getViewer } from "@/lib/viewer";
import { initLingui } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`マップ`) };
}


// The map tab (WBS 3.2.10): all 19 courses as areas, with a bottom sheet that keeps the map in view. Anyone can look
// around; stamps and navigation are for accounts.
export default async function MapPage({ searchParams }: { searchParams: Promise<{ as?: string; stamp?: string; route?: string; stop?: string; place?: string; group?: string }> }) {
  // Everything the page needs is asked at once (each is a trip to the API): none of them waits for another.
  const [i18n, viewer, params, settings, listed, places] = await Promise.all([initLingui(), getViewer(searchParams), searchParams, getMapSettings(), listRoutes(), listPlaces()]);
  const { stamp, route: wantedRoute, stop: wantedStop, place: wantedPlace } = params;
  // Development only: `?stamp=far` and so on pretends the answers of the stamping API, which does not exist yet.
  const stampMock = process.env.NODE_ENV !== "production" && isStampMock(stamp) ? stamp : undefined;

  const summaries = listed;
  const routes = await mapRoutes(summaries, places, viewer, i18n.locale, { stamped: i18n._(msg`スタンプ済み`), closed: i18n._(msg`閉鎖中`), start: i18n._(msg`スタート`), goal: i18n._(msg`ゴール`) });
  const next = `?next=${encodeURIComponent("/map")}`;
  // "Show in the map" from a place page: only an existing course (and a stop of it) is taken over from the address.
  const initialRoute = routes.find((r) => r.id === wantedRoute) ?? null;
  const initialStop = initialRoute?.stops?.find((s) => s.id === wantedStop) ?? null;
  // "Show on map": from a course's page the place is one of that course's own; from the place's own page (no course in the
  // address) it is looked up anywhere, so the sheet opens over the whole map and 戻る comes back to it, not to a course.
  // Places on no course (a station between two courses ...) are marks of the whole map, shown while no course is open.
  const loosePoints = places.filter((p) => p.routes.length === 0).map((p) => placePoint(p, i18n.locale));
  const initialPlace = initialRoute
    ? (initialRoute.points.find((p) => p.id === wantedPlace) ?? null)
    : wantedPlace
      ? ([...routes.flatMap((r) => r.points), ...loosePoints].find((p) => p.id === wantedPlace) ?? null)
      : null;

  return (
    <MapScreen
      initialRouteId={initialRoute?.id ?? null}
      initialStopId={initialStop?.id ?? null}
      initialPlace={initialPlace}
      loosePoints={loosePoints}
      asked={askedGroup(params.group)}
      routes={routes}
      settings={settings}
      locale={i18n.locale}
      loginHref={`/login${next}`}
      stampMock={stampMock}
    />
  );
}
