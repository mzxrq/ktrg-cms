import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { AccessList } from "@/components/AccessList";
import { BackLink } from "@/components/BackLink";
import { buttonStyle } from "@/components/button";
import { CheckOfficial } from "@/components/CheckOfficial";
import { useAboutTime } from "@/components/JourneyFacts";
import { Localized } from "@/components/Localized";
import { Notice } from "@/components/Notice";
import { RichText } from "@/components/RichText";
import { RouteActions } from "@/components/RouteActions";
import { stopName } from "@/components/RouteJourney";
import { buildStops, STUCK_MAP, TWO_COLUMNS } from "@/components/RouteView";
import { StopList } from "@/components/StopList";
import { WideOnly } from "@/components/WideOnly";
import { ElevationProfile } from "@/components/ElevationProfile";
import { TrailMapLoader } from "@/components/map/TrailMapLoader";
import { initLingui } from "@/i18n/server";
import { getRoute, pickText } from "@/lib/content";
import { courseLegs } from "@/lib/course-legs";
import { courseMapRoute } from "@/lib/course-map-route";
import { transitDirections } from "@/lib/navigation/transit-links";
import { isGuidanceOnly, journeyOf, trailStops, walkRows, type TrailStop } from "@/lib/route-stops";
import { getMapSettings } from "@/lib/site-settings";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const i18n = await initLingui();
  const route = await getRoute((await params).id);
  return { title: route ? `${i18n._(msg`行き方`)} → ${pickText(i18n.locale, route.nameJa, route.nameEn)?.text}` : undefined };
}

/** Google Maps with the train and bus times, to or from one end of the walk. Nothing without a checked position. */
function TransitButton({ stop, end, main = false }: { stop: TrailStop; end: "origin" | "destination"; main?: boolean }) {
  const at = stop.type === "stamp" ? stop.spot.position : stop.point.position;
  if (!at?.verified) return null;
  return (
    <a href={transitDirections(end, at)} target="_blank" rel="noopener noreferrer" className={buttonStyle(main ? "primary" : "secondary", "md", "flex w-full")}>
      <Trans>Googleマップで経路を見る</Trans>
      <span aria-hidden="true"> ↗</span>
      <span className="sr-only">
        <Trans>（外部サイトを新しいタブで開きます）</Trans>
      </span>
    </a>
  );
}

function Part({ word, title, children }: { word: ReactNode; title: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="flex flex-wrap items-baseline gap-x-3 font-serif text-2xl font-bold leading-snug text-accent">
        <span className="text-lg text-muted">{word}</span>
        <span className="min-w-0">{title}</span>
      </h2>
      {children}
    </section>
  );
}

function Totals({ km, minutes }: { km: number | null; minutes: number | null }) {
  const about = useAboutTime();
  return <span className="tabular-nums">{[km === null ? null : `${Math.round(km * 10) / 10} km`, minutes === null ? null : about(minutes)].filter(Boolean).join("・")}</span>;
}

// 行き方: the whole day in order, from the visitor's own station to the start, along the course stop by stop, and home again.
export default async function RouteAccessPage({ params }: Props) {
  const i18n = await initLingui();
  const [route, settings] = await Promise.all([params.then((p) => getRoute(p.id)), getMapSettings()]);
  if (!route) notFound();
  const locale = i18n.locale;
  const trail = trailStops(route);
  const journey = journeyOf(trail, route.walkStyle ?? null);
  if (route.status === "soon" || !journey) redirect(`/routes/${route.id}`);

  const rows = walkRows(trail, journey, route.line);
  const legs = courseLegs(rows, route.line, route.lineElevations, route.lineRides, route.points.filter((p) => isGuidanceOnly(p.kind)));
  const goal = rows.find((r) => r.role === "goal")?.stop ?? journey.start;
  const homeward = route.accessPoints.filter((p) => p.serves === "end");
  const outward = route.accessPoints.filter((p) => p.serves !== "end");
  const access = pickText(locale, route.accessJa, route.accessEn);
  // A station passed on the way is where a tired walker can stop.
  const stations = rows.filter((r) => r.role === null && r.atM !== null && r.stop.type === "stamp" && r.stop.spot.kind === "station").flatMap((r) => stopName(r.stop, locale)?.text ?? []);
  const mapRoute = await courseMapRoute(route.id, i18n);
  const spotHref = (id: string) => `/spots/${id}`;
  const stops = buildStops(route, locale, spotHref, { stamped: i18n._(msg`スタンプ済み`), closed: i18n._(msg`閉鎖中`), start: i18n._(msg`スタート`), goal: i18n._(msg`ゴール`) });

  return (
    <div className="wide:@container">
      <div className={TWO_COLUMNS}>
        <div className="flex min-w-0 max-w-prose flex-col gap-10 px-4 has-[[data-fixed-bar]]:pb-20 wide:has-[[data-fixed-bar]]:pb-0">
          <header className="flex flex-col gap-3">
            <BackLink href={`/routes/${route.id}`}>
              <Localized value={pickText(locale, route.nameJa, route.nameEn)} tag={false} />
            </BackLink>
            <h1 className="font-serif text-3xl font-bold leading-tight text-accent">
              <Trans>行き方</Trans> <span aria-hidden="true">→</span> <Localized value={pickText(locale, route.nameJa, route.nameEn)} />
            </h1>
            {mapRoute ? <RouteActions route={mapRoute} settings={settings} /> : null}
          </header>

          <Part word={<Trans>往路</Trans>} title={<Trans><Localized value={stopName(journey.start, locale)} />まで</Trans>}>
            <p className="text-lg leading-8">
              <Trans>現在地からの経路と、電車・バスの時刻をGoogleマップで確認できます。</Trans>
            </p>
            <TransitButton stop={journey.start} end="destination" main />
            {outward.length > 0 ? <AccessList points={outward} locale={locale} /> : null}
            {access ? (
              <div className="whitespace-pre-line text-lg leading-8">
                <RichText text={access.text} lang={access.lang} />
                {access.fallback ? (
                  <p className="mt-2 text-base text-muted">
                    <Trans>この文章は日本語のみです。</Trans>
                  </p>
                ) : null}
              </div>
            ) : null}
          </Part>

          <Part word={<Trans>徒歩</Trans>} title={<Totals km={route.distanceKm} minutes={route.expectedTimeMin} />}>
            <StopList rows={rows} hrefFor={spotHref} locale={locale} legs={legs} />
          </Part>

          <Part word={<Trans>復路</Trans>} title={<Trans><Localized value={stopName(goal, locale)} />から</Trans>}>
            {stations.length > 0 ? (
              <p className="text-lg leading-8">
                <Trans>途中で終了する場合は、{stations.join("・")}から電車を利用できます。</Trans>
              </p>
            ) : null}
            <TransitButton stop={goal} end="origin" />
            {homeward.length > 0 ? <AccessList points={homeward} locale={locale} /> : null}
          </Part>

          <Notice>
            <CheckOfficial />
          </Notice>
        </div>
        {/* On a desktop the course map stays beside the steps, as on the course page; a phone has it on the course page only. */}
        {stops.length > 0 ? (
          <WideOnly>
            <div className={`hidden ${STUCK_MAP}`}>
              <div className="min-h-0 flex-1">
                <TrailMapLoader stops={stops} line={route.line} sideLines={route.sideLines?.map((s) => s.line)} places={[]} draft={route.spots.some((s) => s.position && !s.position.verified)} settings={settings} placesFirst={false} lineElevations={route.lineElevations} />
              </div>
              {route.sketch?.elevations ? (
                <div className="shrink-0">
                  <ElevationProfile elevations={route.sketch.elevations} distanceKm={route.distanceKm} routeLine={route.line} lineElevations={route.lineElevations} rides={route.lineRides} climbSaid={route.elevationGainM !== null} />
                </div>
              ) : null}
            </div>
          </WideOnly>
        ) : null}
      </div>
    </div>
  );
}
