import type { Metadata } from "next";
import Link from "next/link";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { CheckOfficial } from "@/components/CheckOfficial";
import { EmptyState } from "@/components/EmptyState";
import { StoryMotion } from "@/components/landing/StoryMotion";
import { Localized } from "@/components/Localized";
import { Notice } from "@/components/Notice";
import { SignInPrompt } from "@/components/SignInPrompt";
import { bookHeading, BookPage, BookRows, BookTally, EmptyBook, MoundPages, RecentStamps, type BookRow } from "@/components/StampBook";
import { fetchPublicRallies, fetchPublicRally } from "@/lib/api-content";
import { getRoute, listRallies, listRoutes, pickText } from "@/lib/content";
import { courseAhead, courseToContinue } from "@/lib/home-next";
import { getMyStamps } from "@/lib/my-stamps";
import { isSoon } from "@/lib/rally-model";
import { boundMounds, moundRallyOf, newestFirst } from "@/lib/stamp-book";
import { getViewer } from "@/lib/viewer";
import { initLingui } from "@/i18n/server";

// The visitor's stamp book: the latest stamp as its open page, the 28 mounds, each course's seals and badge, and the places
// they have been. A course is chosen on /routes; here is what was collected on it.
export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`スタンプラリー`) };
}

export default async function StampBookPage({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const i18n = await initLingui();
  const locale = i18n.locale;
  const [viewer, published, rallies, routes, mine] = await Promise.all([getViewer(searchParams), fetchPublicRallies(), listRallies(), listRoutes(), getMyStamps()]);
  const ready = routes.filter((r) => r.status === "ready");
  const moundRally = moundRallyOf(published ?? []);
  // shortcut: one read per open course, as on the home page (two are open now); one answer with every place when many are.
  const [found, moundDetail] = await Promise.all([Promise.all(ready.map((r) => getRoute(r.id))), moundRally ? fetchPublicRally(moundRally.id) : null]);
  const details = found.filter((r) => r !== undefined);

  const mounds = moundRally ? boundMounds(moundRally, mine.ids, new Set(moundDetail?.places.filter((p) => p.status === "closed").map((p) => p.id))) : [];
  const moundIds = new Map(moundRally?.places.map((p) => [p.id, p.slot]) ?? []);
  const stamps = newestFirst(details.flatMap((r) => r.spots), mine.at, new Set(moundIds.keys()));
  const latest = stamps[0];
  const latestRoute = latest && details.find((r) => r.spots.some((s) => s.id === latest.place.id));
  const next = courseToContinue(details);

  // A course's row opens its own rally; without one, the course.
  const own = new Map((published ?? []).flatMap((r) => (r.kind === "course" && r.courses.length === 1 ? [[r.courses[0]!.routeId, r.id] as const] : [])));
  const courses: BookRow[] = ready
    .map((r) => {
      const detail = details.find((d) => d.id === r.id);
      const slots = detail ? courseAhead(detail).slots.filter((s) => s.spot.status !== "info").map((s) => mine.ids.has(s.spot.id)) : [];
      const rally = own.get(r.id);
      return { id: r.id, href: rally ? `/rallies/${rally}` : `/routes/${r.id}`, number: r.order, nameJa: r.nameJa, nameEn: r.nameEn, stamped: r.stampedCount ?? 0, total: r.spotCount, slots };
    })
    .sort((a, b) => Number(b.stamped > 0) - Number(a.stamped > 0));
  const ownIds = new Set(own.values());
  const others: BookRow[] = rallies
    .filter((r) => r.id !== moundRally?.id && !ownIds.has(r.id) && !isSoon(r))
    .map((r) => ({ id: r.id, href: `/rallies/${r.id}`, nameJa: r.nameJa, nameEn: r.nameEn, stamped: r.stamped ?? 0, total: r.total, slots: r.slots.map((s) => s.stamped === true) }));

  return (
    <div className="flex flex-col gap-7 pt-4 wide:pt-0">
      {/* Below a desktop the top bar has the title and the "?" (SiteHeader). */}
      <div className="sr-only wide:not-sr-only">
        <div className="flex items-center justify-between gap-3 px-4">
          <h1 className="font-serif text-4xl font-bold text-accent">
            <Trans>スタンプラリー</Trans>
          </h1>
          <Link href="/guide" aria-label={i18n._(msg`ガイド`)} className="hidden size-12 items-center justify-center rounded-full bg-surface text-2xl font-bold text-accent wide:inline-flex">
            ?
          </Link>
        </div>
      </div>

      <StoryMotion className="@container px-4">
        <div className="flex flex-col gap-10 @4xl:grid @4xl:grid-cols-[23rem_minmax(0,1fr)] @4xl:grid-rows-[auto_1fr] @4xl:gap-x-14">
          <div className="mx-auto flex w-full max-w-md flex-col gap-7 @4xl:max-w-none">
            {latest ? (
              <>
                <BookPage
                  spot={latest.place}
                  at={latest.at}
                  mound={mounds.find((m) => m.number === moundIds.get(latest.place.id))}
                  courseJa={latestRoute?.nameJa ?? ""}
                  order={(latestRoute?.spots.findIndex((s) => s.id === latest.place.id) ?? 0) + 1}
                  locale={locale}
                />
                <BookTally count={mine.ids.size} next={next && courseAhead(next).next?.spot} locale={locale} />
                {viewer.signedIn ? null : <div className="-mx-4"><SignInPrompt compact /></div>}
              </>
            ) : (
              <EmptyBook signIn={viewer.signedIn ? null : <div className="-mx-4"><SignInPrompt compact /></div>} />
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-12 @4xl:col-start-2 @4xl:row-span-2 @4xl:row-start-1">
            {moundRally ? <MoundPages mounds={mounds} name={<Localized value={pickText(locale, moundRally.nameJa, moundRally.nameEn)} tag={false} />} href={`/rallies/${moundRally.id}`} /> : null}
            {others.length > 0 ? (
              <section className="flex flex-col gap-3">
                <h2 className={bookHeading}>
                  <Trans>スタンプラリー一覧</Trans>
                </h2>
                <BookRows rows={others} locale={locale} />
              </section>
            ) : null}
            {courses.length > 0 ? (
              <section id="courses" className="flex scroll-mt-20 flex-col gap-3">
                <h2 className={bookHeading}>
                  <Trans>コースのスタンプ</Trans>
                </h2>
                <p className="text-lg leading-relaxed">
                  <Trans>コース内のすべてのスポットでスタンプを集めると、そのコースのバッジを獲得できます。</Trans>
                </p>
                <BookRows rows={courses} locale={locale} />
                {routes.length > ready.length ? (
                  <p className="text-lg text-muted">
                    <Trans>その他のコースは準備中です。</Trans>
                  </p>
                ) : null}
              </section>
            ) : null}
            {!moundRally && others.length === 0 && courses.length === 0 ? (
              <EmptyState title={<Trans>スタンプラリーは準備中です。</Trans>}>
                <Trans>公開され次第、ここにスタンプラリーが表示されます。</Trans>
              </EmptyState>
            ) : null}
          </div>

          {stamps.length > 0 ? (
            <div className="@4xl:col-start-1 @4xl:row-start-2">
              <RecentStamps stamps={stamps} locale={locale} />
            </div>
          ) : null}
        </div>
      </StoryMotion>

      <Notice>
        <CheckOfficial />
      </Notice>
    </div>
  );
}
