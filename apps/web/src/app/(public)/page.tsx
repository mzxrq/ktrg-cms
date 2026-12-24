import { Trans } from "@lingui/react/macro";
import Link from "next/link";
import { HomeProgress, NextHero } from "@/components/landing/HomeProgress";
import { Landing } from "@/components/landing/Landing";
import { listBanners, slidesToShow } from "@/lib/banners";
import { getRoute, listRoutes, sampleContentEnabled } from "@/lib/content";
import { listNotices } from "@/lib/notices";
import { HOME_NOTICES } from "@/lib/notice-link";
import { TrailNotices } from "@/components/landing/TrailNotices";
import { homePhotosFor, homeTextFor } from "@/lib/page-text-server";
import { listPosts } from "@/lib/posts";
import { getHomeLayout, getHomeSections, getMapSettings } from "@/lib/site-settings";
import { sectionsFor } from "@/lib/home-layout";
import { postLinks } from "@/lib/post-link";
import { customPages } from "@/lib/page-text-server";
import { homeIntroVideo } from "@/lib/video";
import { getPrefs } from "@/lib/server-prefs";
import { getViewer } from "@/lib/viewer";
import { initLingui } from "@/i18n/server";
import { courseAhead, courseToContinue } from "@/lib/home-next";
import { courseHook, placesAhead, placesToShow } from "@/lib/home-places";
import { getMyStamps } from "@/lib/my-stamps";
import { TOTAL_STAMPS } from "@/lib/rally";
import { journeyOf, trailStops } from "@/lib/route-stops";

// The home page. A first visit opens on the courses; a returning visitor on their next place and their stamps.

export default async function HomePage({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  // The visitor and the page's data do not depend on each other: one round of requests.
  const i18n = await initLingui();
  const [viewer, all, notices, banners, posts, sections, text, chapterPhotos, mapLook, layout, pages] = await Promise.all([getViewer(searchParams), listRoutes(), listNotices(), listBanners(), listPosts(), getHomeSections(), homeTextFor(i18n.locale), homePhotosFor(i18n.locale), getMapSettings(), getHomeLayout(), customPages()]);
  const routes = all;
  // shortcut: one read per open course for where it starts (two are open now), put the start in the course list's answer when many open.
  const details = (await Promise.all(routes.filter((r) => r.status === "ready").map((r) => getRoute(r.id)))).filter((r) => r !== undefined);
  const starts = Object.fromEntries(details.flatMap((r) => journeyOf(trailStops(r))?.start ? [[r.id, journeyOf(trailStops(r))!.start]] : []));
  const hooks = Object.fromEntries(details.map((r) => [r.id, courseHook(r, i18n.locale)]));
  const introVideo = homeIntroVideo();
  const slides = slidesToShow(banners, sampleContentEnabled());
  const page = { locale: i18n.locale, routes, starts, hooks, places: placesToShow(details), notices, introVideo, slides, posts, showTourism: sections.tourism, text, chapterPhotos, mapLook, links: postLinks(posts, pages) };

  const stamped = routes.reduce((n, r) => n + (r.stampedCount ?? 0), 0);
  // Someone with no account and no stamp yet gets the landing page for a first-time visitor; anyone with progress (a guest's
  // stamps are kept in the browser) gets it shown.
  // The journey scrolls with the page unless an admin chose the older pinned scene (管理 > ページ > ホーム > 詳細設定).
  // Their own stamps, not the courses' counts: the sample courses come with invented ones.
  if (!viewer.signedIn && (await getMyStamps()).ids.size === 0) return <Landing {...page} sections={sectionsFor(layout, "first", i18n.locale)} flow={!sections.pinnedJourney} />;

  const total = routes.reduce((n, r) => n + r.spotCount, 0) || TOTAL_STAMPS;
  const found = courseToContinue(details);
  const way = found && courseAhead(found);
  const ahead = way && { ...way, places: placesAhead(way.slots, way.next?.spot.id) };
  const prefs = await getPrefs();

  // Under the photo of the next place: the notices, the places ahead, this course's stamps, and where it lies among all the courses.
  const top = (
    <div className="flex flex-col gap-8">
      <HomeProgress
        locale={i18n.locale}
        route={found}
        ahead={ahead}
        routes={routes}
        stamped={stamped}
        total={total}
        aside={notices.length > 0 ? <TrailNotices notices={notices} locale={i18n.locale} limit={HOME_NOTICES} className="" /> : undefined}
      />
      {prefs.setupDone ? null : (
        <Link href="/welcome" className="tap-target mx-auto flex w-full max-w-5xl flex-col px-5 @[34rem]:px-6">
          <span className="flex flex-col rounded-lg bg-paper/80 p-5">
            <span className="text-xl font-bold text-accent">
              <Trans>表示を見やすく設定しませんか？</Trans>
            </span>
            <span className="mt-1 text-lg">
              <Trans>文字やボタンの大きさを変更できます。</Trans>
            </span>
          </span>
        </Link>
      )}
    </div>
  );

  // flow here only sets the chapter headings across on a desktop (there is no journey for a returning visitor).
  return <Landing {...page} hero={found ? <NextHero route={found} start={ahead?.start} next={ahead?.next ?? null} first={stamped === 0} locale={i18n.locale} /> : undefined} top={top} nextId={found?.id} newcomer={stamped === 0} sections={sectionsFor(layout, "member", i18n.locale)} flow={!sections.pinnedJourney} />;
}
