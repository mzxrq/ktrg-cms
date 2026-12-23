import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { listPlaces, listRoutes } from "@/lib/content";
import { mapRoutes } from "@/lib/map-routes";
import type { MapScreenRoute } from "@/lib/map-screen";
import { getViewer } from "@/lib/viewer";

/** One course as the map builds it, so ナビ開始 on the course's own pages is the map's (NavigationStart). */
export async function courseMapRoute(id: string, i18n: I18n): Promise<MapScreenRoute | undefined> {
  const [summaries, directory, viewer] = await Promise.all([listRoutes(), listPlaces(), getViewer()]);
  const summary = summaries.find((r) => r.id === id);
  if (!summary) return undefined;
  return (await mapRoutes([summary], directory, viewer, i18n.locale, { stamped: i18n._(msg`スタンプ済み`), closed: i18n._(msg`閉鎖中`), start: i18n._(msg`スタート`), goal: i18n._(msg`ゴール`) }))[0];
}
