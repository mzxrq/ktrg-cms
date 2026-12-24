import Link from "next/link";
import type { ReactNode } from "react";
import { buttonStyle } from "@/components/button";
import { CheckOfficial } from "@/components/CheckOfficial";
import { Trans } from "@lingui/react/macro";
import { ElevationProfile } from "@/components/ElevationProfile";
import { StoryMotion } from "@/components/landing/StoryMotion";
import { EmptyState } from "@/components/EmptyState";
import { ExpandableText } from "@/components/ExpandableText";
import { Fold } from "@/components/Fold";
import { FoldJumps } from "@/components/FoldJumps";
import { CoverPhoto } from "@/components/CoverPhoto";
import { NameRuby } from "@/components/Ruby";
import { AdminOnlyBadge } from "@/components/AdminOnlyBadge";
import { AccessList } from "@/components/AccessList";
import { FileVideoPlayer } from "@/components/FileVideo";
import { IntroVideo } from "@/components/IntroVideo";
import { LastUpdated } from "@/components/LastUpdated";
import { Notice } from "@/components/Notice";
import { PlaceLine } from "@/components/PlaceLine";
import { RichText } from "@/components/RichText";
import { JourneySentence, RouteJourney } from "@/components/RouteJourney";
import { PlacePhotos } from "@/components/landing/PlacePhotos";
import { highlightsOf } from "@/lib/home-places";
import { RouteStats, WalkFigures } from "@/components/RouteStats";
import { StopList } from "@/components/StopList";
import type { MapStop } from "@/components/map/TrailMap";
import { TrailMapLoader } from "@/components/map/TrailMapLoader";
import type { RouteDetail } from "@/lib/content";
import type { MapSettings } from "@/lib/map-settings";
import { municipalityName } from "@/lib/municipalities";
import { pickText } from "@/lib/pick-text";
import { flyStopOf } from "@/lib/fly-along";
import { stampAtOf } from "@/lib/stamp-point";
import { pointsAsPlaces } from "@/lib/point-places";
import { isGuidanceOnly, journeyOf, roleLabel, stopRoles, trailStops, walkRows } from "@/lib/route-stops";
import type { MapPlace } from "@/lib/places";
import { parseVideoFile, parseVideoUrl } from "@/lib/video";

/** From @4xl: the map's column, stuck to the top of the screen at the screen's height, with its right edge and its top at the
 * screen's (the page's own padding is pulled back: 2rem above, and on the right the page's 2.5rem plus the space beside a
 * centred page, max-w-6xl = 72rem in app/(public)/layout.tsx: change them together). */
export const STUCK_MAP = "@4xl:flex @4xl:flex-col @4xl:sticky @4xl:top-0 @4xl:-mt-8 @4xl:-mr-[calc(max(0px,(100vw-var(--rail,0px)-72rem)/2)+2.5rem)] @4xl:h-svh";
/** The two columns beside each other from @4xl: the words, then the map. */
export const TWO_COLUMNS = "@4xl:grid @4xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] @4xl:items-start @4xl:gap-x-6";

/** Stops that have a position become map markers, numbered by their place in the list. */
export function buildStops(
  route: RouteDetail,
  locale: string,
  spotHref: (id: string) => string,
  labels: { stamped: string; closed: string; start: string; goal: string },
): MapStop[] {
  // Every place along the walk is a pin, numbered by its index (a side trip has none). A place without a stamp is a square pin.
  const trail = trailStops(route);
  const roles = stopRoles(journeyOf(trail, route.walkStyle ?? null));
  return trail.flatMap((stop): MapStop[] => {
    const item = stop.type === "stamp" ? stop.spot : stop.point;
    if (!item.position) return [];
    const name = pickText(locale, item.nameJa, item.nameEn);
    if (!name) return [];
    const stamped = stop.type === "stamp" ? stop.spot.stamped : null;
    const status = stop.type === "stamp" ? stop.spot.status : (stop.point.status ?? "open");
    const parts = [stop.number === null ? name.text : `${stop.number}. ${name.text}`];
    const roleWord = roleLabel(roles.get(item.id), labels);
    if (roleWord) parts.push(roleWord);
    if (stamped) parts.push(labels.stamped);
    if (status === "closed") parts.push(labels.closed);
    // Whether the fly-along stops here, and what it shows (the admin's settings, else automatic).
    const fly = flyStopOf({ ...item, stampable: stop.type === "stamp" }, locale);
    const stampAt = stop.type === "stamp" ? stampAtOf(stop.spot) : null;
    return [
      {
        id: item.id,
        order: stop.number,
        name: name.text,
        label: parts.join(", "),
        nameLang: name.lang,
        position: { lat: item.position.lat, lng: item.position.lng },
        kind: item.kind,
        stamped,
        status,
        href: spotHref(item.id),
        ...(item.photoUrl ? { photo: { src: item.photoUrl, alt: "" } } : {}),
        ...(item.stopBy ? { sideTrip: true } : {}),
        ...(stop.type === "point" ? { noStamp: true } : {}),
        ...(roles.has(item.id) ? { role: roles.get(item.id) } : {}),
        ...(fly ? { fly } : {}),
        ...(stampAt ? { stampAt } : {}),
      },
    ];
  });
}

export interface RouteViewProps {
  route: RouteDetail;
  locale: string;
  places: MapPlace[];
  settings: MapSettings;
  placesFirst: boolean;
  labels: { stamped: string; closed: string; start: string; goal: string };
  /** Where a place's own page is. The admin's preview points these at nothing. */
  spotHref: (id: string) => string;
  /** The visitor's actions (RouteActions: navigation, offline map, bookmark). The admin's preview leaves it out. */
  actions?: ReactNode;
  /** The course's 行き方 page. The admin's preview leaves it out. */
  accessHref?: string;
  /** Trail notices for this route: right under the name and the numbers (safety first, but after the cover). */
  notices?: ReactNode;
  /** Show "スタンプ 3 / 14" over the walk: only for a visitor who has stamped somewhere (the admin's preview leaves it out). */
  showStampCount?: boolean;
  /** The "back to the list" link: it leads the left column (so on a wide page the map can start at the very top). */
  back?: ReactNode;
}

/**
 * The body of a route page: header with stat tiles, elevation profile, the guidance video when there is one, the map
 * and the places (stamp places numbered, the others marked "no stamp") as a trail. The public page and the admin's live preview both render this, so what an
 * editor sees while typing is what visitors get. It reads no cookies and calls no server API.
 */
export function RouteView({ route, locale, places, settings, placesFirst, labels, spotHref, actions, accessHref, notices, showStampCount = false, back }: RouteViewProps) {
  const description = pickText(locale, route.descriptionJa, route.descriptionEn);
  const stops = buildStops(route, locale, spotHref, labels);
  const draftPositions = route.spots.some((s) => s.position && !s.position.verified);
  const title = pickText(locale, route.nameJa, route.nameEn);
  // The English site shows the English video when the route has one, and the Japanese video otherwise.
  const englishVideo = locale === "en" && !!route.videoUrlEn;
  const videoSource = englishVideo ? (route.videoUrlEn ?? null) : route.videoUrl;
  const video = parseVideoUrl(videoSource);
  const videoFile = video ? null : parseVideoFile(videoSource);
  const { stampedCount, spotCount } = route;
  const history = pickText(locale, route.historyJa, route.historyEn);
  const access = pickText(locale, route.accessJa, route.accessEn);
  const sights = highlightsOf(route);
  const advice = pickText(locale, route.adviceJa ?? null, route.adviceEn ?? null);
  const source = pickText(locale, route.sourceJa ?? null, route.sourceEn ?? null);
  // The places to visit are pins of their own; only the guiding points (turns, dangers) stay among the small place marks.
  const mapPlaces = [...places, ...pointsAsPlaces(route.points.filter((p) => isGuidanceOnly(p.kind)), locale)];
  const trail = trailStops(route);
  const journey = journeyOf(trail, route.walkStyle ?? null);
  const rows = walkRows(trail, journey, route.line);
  // How to get there has its own page (行き方), one button under the name; here only when that page is not there (no course line
  // to follow yet, or the admin's preview).
  const accessHere = !(accessHref && journey) && (access !== null || journey !== null || route.accessPoints.length > 0);
  // The titles in the sticky bar: each opens its fold (an id on the section that holds it).
  const jumps = [
    history ? { id: "history", label: <Trans>歴史</Trans> } : null,
    // The video sits right under the history on the page, so its tab follows 歴史 (user, 2026-11-19).
    video || videoFile ? { id: "video", label: <Trans>動画</Trans> } : null,
    stops.length > 0 ? { id: "map", label: <Trans>地図</Trans> } : null,
    trail.length > 0 ? { id: "walk", label: <Trans>道のり</Trans> } : null,
    accessHere ? { id: "access", label: <Trans>アクセス</Trans> } : null,
  ].filter((j) => j !== null);
  const photoName = pickText(locale, route.photoNameJa ?? null, route.photoNameEn ?? null)?.text;
  const photo = route.photoUrl ? { src: route.photoUrl, alt: photoName ?? pickText(locale, route.nameJa, route.nameEn)?.text ?? route.nameJa, caption: photoName, credit: route.photoCredit ?? null, focus: route.photoFocus ?? null } : null;

  // One column (the phone, and the admin's narrow preview). When the box this sits in is wide (a desktop page), two
  // columns: the photo, the name and the numbers, the story and the access on the left; the elevation, the video, the map
  // and the stops on the right. It follows the width of its own box (a container query), not the screen's, so the preview
  // beside the admin form stays one column. In one column the order is the one for deciding and walking (each part's
  // `order-n`): the cover with the name and the numbers, the short description, what there is to
  // see, the story and the video (folded), the map and the climb, the walk from start to goal, then the rest. The two wrappers are
  // `contents` there, so they take no space of their own.
  const SIDE = "contents @4xl:flex @4xl:min-w-0 @4xl:flex-col @4xl:gap-6";
  // On a phone the map's column takes no space of its own (the map is one of the folds).
  const MAP_COLUMN = `contents ${STUCK_MAP}`;
  // A container (and so two columns from @4xl) on a desktop only: a tablet page is full width now and reads like a phone
  // (2026-11-19: at 896 px the split opened early and the map column pushed the page sideways).
  return (
    // The room at the end for the stuck action bar is on the course page's wrapper, which also holds the rows after this.
    <div className="wide:@container flex flex-col gap-6">
      <div className={`flex flex-col gap-6 ${TWO_COLUMNS}`}>
        <div className={SIDE}>
          {back ? <div className="order-0 px-4 @4xl:order-none">{back}</div> : null}
          {/* The cover: in one column the photo runs edge to edge and fades into the page at the bottom, and the name sits on the
              fade, so photo and title read as one. In two columns it is a plain framed photo with the name under it. */}
          {photo ? (
            // The same cover at every width (2026-11-11): the photo runs to the edge of its column and fades into the page, and
            // the name sits on the fade, as on a phone. (The vertical name beside a framed photo is gone.)
            <div className="order-1 @4xl:order-none">
              <CoverPhoto photo={photo} flat />
            </div>
          ) : null}
          <header className={`relative order-2 px-4 @4xl:order-none ${photo ? "-mt-20" : ""}`}>
            {/* In Japanese the name can carry its reading over it; the heading sits a little lower to give the reading room. */}
            <h1 className="min-w-0 font-serif text-4xl font-bold leading-tight text-accent has-[rt]:pt-4">
              <NameRuby title={title} reading={route.nameKana} />
            </h1>
            {route.adminOnly ? (
              <p className="mt-2">
                <AdminOnlyBadge />
              </p>
            ) : null}
            <p className="mt-2 flex flex-wrap gap-x-3 text-lg text-muted">
              <span className="font-bold text-ink">
                <Trans>コース{route.order}</Trans>
              </span>
              {route.prefecture || route.municipalities.length > 0 ? (
                <span>
                  <PlaceLine prefecture={route.prefecture} place={municipalityName(locale, route.municipalities)} locale={locale} />
                </span>
              ) : null}
            </p>
            {/* First what decides a visit: how big the walk is, from where to where, and how to get there (2026-12-23). */}
            <WalkFigures route={route} />
            {journey ? <JourneySentence journey={journey} locale={locale} /> : null}
            {/* Then how hard it is: the shape of the walk and its two levels (the figures are above). */}
            <div className="mt-4 empty:hidden">
              <RouteStats route={{ ...route, distanceKm: null, elevationGainM: null, expectedTimeMin: null }} icons tips walkStyle={journey?.style ?? null} />
            </div>
            {accessHref && journey ? (
              <Link href={accessHref} className={buttonStyle("secondary", "md", "mt-5 flex w-full wide:max-w-md")}>
                <Trans>アクセス（電車・バス）</Trans>
              </Link>
            ) : null}
            {/* The three actions: a bar above the tab bar on a phone, a row here beside the sidebar (RouteActions). */}
            {actions}
          </header>

          {jumps.length >= 2 ? <FoldJumps items={jumps} /> : null}

          {notices ? <div className="order-4 flex flex-col gap-3 @4xl:order-none @4xl:[&>section]:mx-0">{notices}</div> : null}

          <section className="order-5 flex flex-col gap-5 px-4 empty:hidden @4xl:order-none">
            {description ? (
              <ExpandableText text={description.text} className="max-w-prose whitespace-pre-line text-lg leading-8">
                <RichText text={description.text} lang={description.lang} />
              </ExpandableText>
            ) : null}
          </section>

          {sights.length > 0 ? (
            <section className="order-5 flex flex-col gap-3 @4xl:order-none">
              <h2 className="mx-4 border-l-4 border-brand pl-3 font-serif text-xl font-bold text-accent">
                <Trans>このコースの見どころ</Trans>
              </h2>
              {/* Its own container: the block lays itself out for this column, not for the whole page. */}
              <div className="@container px-2">
                <PlacePhotos places={sights} locale={locale} hrefFor={spotHref} />
              </div>
            </section>
          ) : null}

          {/* Why to walk it comes before the map and the long list; folds, shut at first (open from @4xl, see Fold). */}
          {history ? (
            <section id="history" className="order-6 px-4 scroll-mt-[calc(5rem+var(--top-clear))] @4xl:order-none">
              <Fold title={<span className="border-l-4 border-brand pl-3 font-serif text-accent"><Trans>歴史・由来</Trans></span>}>
                <ExpandableText text={history.text} className="max-w-prose whitespace-pre-line text-lg leading-8">
                  <RichText text={history.text} lang={history.lang} />
                </ExpandableText>
                {history.fallback ? (
                  <p className="mt-2 text-base text-muted">
                    <Trans>この文章は日本語のみです。</Trans>
                  </p>
                ) : null}
              </Fold>
            </section>
          ) : null}

          {video || videoFile ? (
            <section id="video" className="order-6 px-4 scroll-mt-[calc(5rem+var(--top-clear))] @4xl:order-none">
              <Fold title={<span className="border-l-4 border-brand pl-3 font-serif text-accent"><Trans>コースの動画</Trans></span>}>
                <div className="flex flex-col gap-3">
                  {video ? (
                    <IntroVideo video={video} title={pickText(locale, route.nameJa, route.nameEn)?.text ?? route.nameJa} />
                  ) : videoFile ? (
                    <FileVideoPlayer key={videoFile.src} video={videoFile} subtitles={englishVideo ? route.videoSubtitlesEn === true : route.videoSubtitles === true} language={englishVideo ? "en" : "ja"} version={route.updatedAt ?? null} title={pickText(locale, route.nameJa, route.nameEn)?.text ?? route.nameJa} />
                  ) : null}
                  {englishVideo ? null : <LastUpdated iso={route.videoUpdatedAt} locale={locale} />}
                </div>
              </Fold>
            </section>
          ) : null}

          {trail.length === 0 ? (
            <div className="order-9 @4xl:order-none">
              <EmptyState title={<Trans>スポット情報は準備中です。</Trans>}>
                <Trans>公開され次第、ここにスポット一覧が表示されます。</Trans>
              </EmptyState>
            </div>
          ) : (
            <section id="walk" className="order-9 px-4 scroll-mt-[calc(5rem+var(--top-clear))] @4xl:order-none">
              <Fold
                open
                title={<span className="border-l-4 border-brand pl-3 font-serif text-accent"><Trans>道のり</Trans></span>}
                aside={
                  showStampCount && stampedCount !== null && spotCount > 0 ? (
                    <Trans>
                      スタンプ {stampedCount} / {spotCount}
                    </Trans>
                  ) : null
                }
              >
                <StopList rows={rows} hrefFor={spotHref} locale={locale} />
              </Fold>
            </section>
          )}

          {accessHere ? (
            <section id="access" className="order-11 px-4 scroll-mt-[calc(5rem+var(--top-clear))] @4xl:order-none">
              <Fold title={<span className="border-l-4 border-brand pl-3 font-serif text-accent"><Trans>アクセス・交通</Trans></span>}>
                <div className="flex flex-col gap-4">
                  {journey ? <RouteJourney journey={journey} locale={locale} /> : null}
                  {route.accessPoints.length > 0 ? <AccessList points={route.accessPoints} locale={locale} /> : null}
                  {access ? (
                    <div>
                      <ExpandableText text={access.text} className="max-w-prose whitespace-pre-line text-lg leading-8">
                        <RichText text={access.text} lang={access.lang} />
                      </ExpandableText>
                {access.fallback ? (
                  <p className="mt-2 text-base text-muted">
                    <Trans>この文章は日本語のみです。</Trans>
                  </p>
                ) : null}
                    </div>
                  ) : null}
                </div>
              </Fold>
            </section>
          ) : null}

          {advice ? (
            <section id="advice" className="order-12 px-4 scroll-mt-[calc(5rem+var(--top-clear))] @4xl:order-none">
              <Fold title={<span className="border-l-4 border-brand pl-3 font-serif text-accent"><Trans>アドバイス</Trans></span>}>
                <ExpandableText text={advice.text} className="max-w-prose whitespace-pre-line text-lg leading-8">
                  <RichText text={advice.text} lang={advice.lang} />
                </ExpandableText>
                {advice.fallback ? (
                  <p className="mt-2 text-base text-muted">
                    <Trans>この文章は日本語のみです。</Trans>
                  </p>
                ) : null}
              </Fold>
            </section>
          ) : null}

          {source ? (
            <section className="order-13 px-4 @4xl:order-none">
              <Fold title={<span className="border-l-4 border-brand pl-3 font-serif text-accent"><Trans>出典</Trans></span>}>
                <div className="max-w-prose whitespace-pre-line text-base leading-7 text-muted">
                  <RichText text={source.text} lang={source.lang} />
                </div>
              </Fold>
            </section>
          ) : null}
        </div>

        {stops.length > 0 || route.sketch?.elevations ? (
          <div className={MAP_COLUMN}>
            {stops.length > 0 ? (
              <section id="map" className="order-7 px-4 scroll-mt-[calc(5rem+var(--top-clear))] @4xl:order-none @4xl:min-h-0 @4xl:flex-1 @4xl:px-0">
                <Fold open className="fold-bare" title={<span className="border-l-4 border-brand pl-3 font-serif text-accent"><Trans>地図</Trans></span>}>
                  <TrailMapLoader stops={stops} line={route.line} sideLines={route.sideLines?.map((s) => s.line)} places={mapPlaces} draft={draftPositions} settings={settings} placesFirst={placesFirst} lineElevations={route.lineElevations} />
                </Fold>
              </section>
            ) : null}
            {/* The elevation profile sits right under the map: on a phone in the page's order, from @4xl under the sticky map. */}
            {route.sketch?.elevations ? (
              <section className="order-8 px-4 @4xl:order-none @4xl:shrink-0 @4xl:px-0">
                <StoryMotion>
                  <ElevationProfile elevations={route.sketch.elevations} distanceKm={route.distanceKm} routeLine={route.line} lineElevations={route.lineElevations} rides={route.lineRides} climbSaid={route.elevationGainM !== null} />
                </StoryMotion>
              </section>
            ) : null}
          </div>
        ) : null}
      </div>

      <Notice>
        <CheckOfficial />
      </Notice>
      <LastUpdated iso={route.updatedAt} locale={locale} className="px-4" />
    </div>
  );
}
