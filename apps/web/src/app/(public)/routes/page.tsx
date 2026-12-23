import Link from "next/link";
import { CheckOfficial } from "@/components/CheckOfficial";
import type { Metadata } from "next";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { EmptyState } from "@/components/EmptyState";
import { Notice } from "@/components/Notice";
import { PrefectureFilter } from "@/components/PrefectureFilter";
import { SignInPrompt } from "@/components/SignInPrompt";
import { SoonCourses } from "@/components/SoonCourses";
import { buttonStyle } from "@/components/button";
import { CourseCardList } from "@/components/landing/CourseCards";
import { courseHook } from "@/lib/home-places";
import { nodeState } from "@/lib/ribbon";
import { journeyOf, trailStops } from "@/lib/route-stops";
import { filterByPrefectures, getRoute, listRoutes, parsePrefectures, prefecturesOf, prefectures } from "@/lib/content";
import { getViewer } from "@/lib/viewer";
import { initLingui } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`コース`) };
}

const GROUP_TITLE = "border-l-4 border-brand pl-3 font-serif text-xl font-bold text-accent wide:text-2xl";

// Route list (WBS 3.2.3): the courses that can be walked now as large cards, then the ones in preparation as short rows.
export default async function RoutesPage({
  searchParams,
}: {
  searchParams: Promise<{ pref?: string; as?: string }>;
}) {
  const i18n = await initLingui();
  const [viewer, { pref }, all] = await Promise.all([getViewer(searchParams), searchParams, listRoutes()]);
  const active = parsePrefectures(pref);

  const routes = filterByPrefectures(all, active);
  const isSoon = (r: (typeof all)[number]) => nodeState({ status: r.status, stamped: r.stampedCount, total: r.spotCount }) === "soon";
  const open = routes.filter((r) => !isSoon(r));
  const soon = routes.filter(isSoon);
  // shortcut: one read per open course, as on the home page (two are open now), put both in the course list's answer when many open.
  const details = (await Promise.all(open.map((r) => getRoute(r.id)))).filter((r) => r !== undefined);
  const starts = Object.fromEntries(details.flatMap((r) => (journeyOf(trailStops(r))?.start ? [[r.id, journeyOf(trailStops(r))!.start]] : [])));
  const hooks = Object.fromEntries(details.map((r) => [r.id, courseHook(r, i18n.locale)]));
  const available = prefectures.filter((p) => all.some((r) => prefecturesOf(r).includes(p)));
  const base = "/routes";

  return (
    <div className="flex flex-col gap-6 wide:gap-8">
      <div className="flex flex-col gap-6 wide:flex-row wide:items-end wide:justify-between">
      {/* On a phone the top bar carries the title; the heading stays here for screen readers and for a wider page. */}
      <section className="px-4 sr-only wide:not-sr-only">
        <h1 className="text-3xl font-bold wide:text-4xl">
          <Trans>コース一覧</Trans>
        </h1>
      </section>

      <div className="wide:shrink-0">
        <PrefectureFilter base={base} available={available} active={active} />
      </div>
      </div>

      {all.length === 0 ? (
        <EmptyState title={<Trans>コースの案内は準備中です。</Trans>}>
          <Trans>公開され次第、ここにコースが表示されます。</Trans>
        </EmptyState>
      ) : routes.length === 0 ? (
        <EmptyState title={<Trans>この地域のコースはまだありません。</Trans>}>
          <Link href={base} className="tap-target inline-flex items-center font-bold text-accent underline underline-offset-4">
            <Trans>すべてのコースを見る</Trans>
          </Link>
        </EmptyState>
      ) : (
        <div className="@container flex flex-col gap-10 px-4">
          <section className="flex flex-col gap-5">
            <h2 className={GROUP_TITLE}>
              <Trans>今歩けるコース</Trans>
            </h2>
            {open.length > 0 ? (
              <CourseCardList routes={open} starts={starts} hooks={hooks} locale={i18n.locale} full />
            ) : (
              <p className="text-lg">
                <Trans>この地域のコースは、すべて準備中です。</Trans>
              </p>
            )}
            <Link href="/map" className={buttonStyle("secondary", "lg", "flex @[42rem]:self-start")}>
              <Trans>コースを地図で見る</Trans>
            </Link>
          </section>
          {soon.length > 0 ? (
            <section className="flex flex-col gap-4">
              <h2 className={GROUP_TITLE}>
                <Trans>準備中のコース</Trans>
              </h2>
              <SoonCourses routes={soon} locale={i18n.locale} />
            </section>
          ) : null}
        </div>
      )}

      {viewer.signedIn ? null : (
        <div className="wide:max-w-2xl">
          <SignInPrompt />
        </div>
      )}

      <Notice>
        <CheckOfficial />
      </Notice>
    </div>
  );
}
