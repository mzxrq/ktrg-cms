import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { BackLink } from "@/components/BackLink";
import { TrailNotices } from "@/components/landing/TrailNotices";
import { listNotices } from "@/lib/notices";
import { CoverPhoto } from "@/components/CoverPhoto";
import { NameRuby } from "@/components/Ruby";
import { PlaceLine } from "@/components/PlaceLine";
import { RouteActions } from "@/components/RouteActions";
import { RouteStats } from "@/components/RouteStats";
import { TrailMapLoader } from "@/components/map/TrailMapLoader";
import { mapRoutes } from "@/lib/map-routes";
import { municipalityName } from "@/lib/municipalities";
import { getViewer } from "@/lib/viewer";
import { ShareButtons } from "@/components/ShareButtons";
import { RouteView } from "@/components/RouteView";
import Link from "next/link";
import { ChevronIcon } from "@/components/icons";
import { getRoute, listPlaces, listPlacesForRoute, listRoutes, pickText, toMapPlace } from "@/lib/content";
import { initLingui } from "@/i18n/server";
import { getMapSettings } from "@/lib/site-settings";
import { getMyStamps } from "@/lib/my-stamps";
import { getPrefs } from "@/lib/server-prefs";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ as?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const i18n = await initLingui();
  const route = await getRoute((await params).id);
  return { title: route ? pickText(i18n.locale, route.nameJa, route.nameEn)?.text : undefined };
}

// Route page (WBS 3.2.4, 3.2.8). The body is RouteView, shared with the admin's live preview.
export default async function RouteDetailPage({ params }: Props) {
  const i18n = await initLingui();
  // Each of these is a trip to the API and none needs another's answer: ask them all at once.
  // getMyStamps is cached per request (getRoute asks it too), so knowing whether the visitor has stamped anywhere costs nothing.
  const [found, prefs, settings, allNotices, mine] = await Promise.all([params.then((p) => getRoute(p.id)), getPrefs(), getMapSettings(), listNotices(), getMyStamps()]);
  if (!found) notFound();
  const route = found;
  // An old link or a bookmark can still land here; the name says which course, and there is nothing to read yet.
  if (route.status === "soon") {
    const name = pickText(i18n.locale, route.nameJa, route.nameEn);
    const photoName = pickText(i18n.locale, route.photoNameJa ?? null, route.photoNameEn ?? null)?.text;
    return (
      <div className="flex flex-col gap-4">
        <div className="px-4">
          <BackLink href="/routes">
            <Trans>コース一覧</Trans>
          </BackLink>
        </div>
        {route.photoUrl ? (
          // Blurred as in the course list (RoutePill): a course that is not ready shows its photo soft.
          <div className="overflow-hidden">
            <div className="scale-110 blur-[6px] saturate-50">
              <CoverPhoto photo={{ src: route.photoUrl, alt: "", caption: photoName, credit: route.photoCredit ?? null, focus: route.photoFocus ?? null }} flat />
            </div>
          </div>
        ) : null}
        <div className={`flex flex-col gap-4 px-4 ${route.photoUrl ? "-mt-20 relative" : ""}`}>
          <h1 className="font-serif text-3xl font-bold text-accent">
            <NameRuby title={name} reading={route.nameKana} />
          </h1>
          {route.prefecture || route.municipalities.length > 0 ? (
            <p className="text-lg text-muted">
              <PlaceLine prefecture={route.prefecture} place={municipalityName(i18n.locale, route.municipalities)} locale={i18n.locale} />
            </p>
          ) : null}
          <p className="rounded-lg bg-surface p-4 text-lg font-bold">
            <Trans>この区間は、準備中です。</Trans>
          </p>
          <RouteStats route={route} icons tips />
        </div>
        {/* The checked line only (route.line is empty until it is checked); no stops. */}
        {route.line ? (
          <div className="px-4">
            <TrailMapLoader stops={[]} line={route.line} places={[]} draft={false} settings={settings} placesFirst={prefs.placesOnMap} />
          </div>
        ) : null}
      </div>
    );
  }
  // The places are looked up by the route's number, so they wait for the route.
  const placeRows = await listPlacesForRoute(route.order);
  const places = placeRows.map((p) => toMapPlace(i18n.locale, p));
  // The one course as the map builds it, so ナビ開始 here is the map's own (NavigationStart).
  const [summaries, directory, viewer] = await Promise.all([listRoutes(), listPlaces(), getViewer()]);
  const summary = summaries.find((r) => r.id === route.id);
  const mapRoute = summary
    ? (await mapRoutes([summary], directory, viewer, i18n.locale, { stamped: i18n._(msg`スタンプ済み`), closed: i18n._(msg`閉鎖中`), start: i18n._(msg`スタート`), goal: i18n._(msg`ゴール`) }))[0]
    : undefined;
  const notices = allNotices.filter((n) => n.routeId === null || n.routeId === route.id);

  return (
    // Room at the end while the action bar is stuck to the bottom (RouteActions marks it data-fixed-bar): here, not in
    // RouteView, so the back link and the share row after it stay clear of the bar too.
    <div className="flex flex-col gap-6 has-[[data-fixed-bar]]:pb-20 @4xl:has-[[data-fixed-bar]]:pb-0">
      <RouteView
        back={
          <BackLink href="/routes">
            <Trans>コース一覧</Trans>
          </BackLink>
        }
        route={route}
        locale={i18n.locale}
        places={places}
        settings={settings}
        placesFirst={prefs.placesOnMap}
        labels={{ stamped: i18n._(msg`スタンプ済み`), closed: i18n._(msg`閉鎖中`), start: i18n._(msg`スタート`), goal: i18n._(msg`ゴール`) }}
        spotHref={(id) => `/spots/${id}`}
        actions={mapRoute ? <RouteActions route={mapRoute} settings={settings} /> : null}
        showStampCount={mine.ids.size > 0}
        notices={
          notices.length > 0 ? (
            <>
              <TrailNotices notices={notices} locale={i18n.locale} />
              <a href={`/notices/feed.xml?route=${encodeURIComponent(route.id)}${i18n.locale === "en" ? "&lang=en" : ""}`} className="tap-target mx-4 inline-flex w-fit items-center text-base text-accent underline @4xl:mx-0">
                <Trans>このコースのお知らせをフィードで受け取る</Trans>
              </a>
            </>
          ) : null
        }
      />
      {/* The page ends back at the list of courses (2026-11-16, user: つぎのルート read like a story's next path). */}
      <Link href="/routes" className="tap-target mx-4 flex items-center justify-between gap-3 rounded-lg bg-surface p-4 no-underline text-xl font-bold">
        <Trans>コース一覧にもどる</Trans>
        <ChevronIcon />
      </Link>
      {/* Share: handy, but not what a visitor opens the page for, so it comes last (the bookmark is in the jump bar). */}
      <div className="px-4 print:hidden">
        <ShareButtons title={route.nameJa} />
      </div>
    </div>
  );
}
