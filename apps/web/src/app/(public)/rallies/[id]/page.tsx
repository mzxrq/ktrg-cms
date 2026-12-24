import { SITE } from "@/lib/site";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { BackLink } from "@/components/BackLink";
import { CertificateButton } from "@/components/CertificateButton";
import { BookmarkButton } from "@/components/BookmarkButton";
import { RallyNearbyStamp } from "@/components/RallyNearbyStamp";
import { Bar } from "@/components/RallyViews";
import { RallyBook } from "@/components/RallyBook";
import { stampStatusSource } from "@/lib/stamp-point";
import { BOOK_SIDE_ID } from "@/lib/rally-book";
import { Medal } from "@/components/Medal";
import { ChevronIcon } from "@/components/icons";
import { Localized } from "@/components/Localized";
import { RoutePhoto } from "@/components/RoutePhoto";
import { bookHeading, bookPaper, MoundSheets } from "@/components/StampBook";
import { StampGrid } from "@/components/StampGrid";
import { TOTAL_MOUNDS } from "@/lib/rally";
import { boundMounds, moundRallyOf } from "@/lib/stamp-book";
import { fetchPublicPlaces, fetchPublicRallies, fetchPublicRally } from "@/lib/api-content";
import { getRoute, listRallies, listRoutes, pickText } from "@/lib/content";
import { bookPages } from "@/lib/rally-book";
import { getMyStamps } from "@/lib/my-stamps";
import { isSoon } from "@/lib/rally-model";
import { getViewer } from "@/lib/viewer";
import { initLingui } from "@/i18n/server";
import { buttonStyle } from "@/components/button";
import { offersNoStamp } from "@/lib/spot-status";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ as?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const i18n = await initLingui();
  const rally = await fetchPublicRally((await params).id);
  return { title: rally ? pickText(i18n.locale, rally.nameJa, rally.nameEn)?.text : undefined };
}

// One rally of the stamp book: how far along the visitor is, the next place, and the stamps themselves, each opening its
// place. The distance and time are the course page's (2026-12-24, user).
export default async function RallyPage({ params, searchParams }: Props) {
  const i18n = await initLingui();
  const { id } = await params;
  const [viewer, detail, published, rallies, mine, routes, directory] = await Promise.all([getViewer(searchParams), fetchPublicRally(id), fetchPublicRallies(), listRallies(), getMyStamps(), listRoutes(), fetchPublicPlaces()]);
  const rally = rallies.find((r) => r.id === id);
  if (!detail || !rally) notFound();

  const name = pickText(i18n.locale, rally.nameJa, rally.nameEn)?.text ?? rally.nameJa;
  const held = [...mine.ids];
  const finishedAt = mine.completed.get(id) ?? null;
  const heldSet = new Set(held);
  // Each place's book page: its own text, the course's access text and the nearest toilet of the directory (checked positions only).
  const pages = bookPages({
    places: detail.places.map((p) => ({
      id: p.id,
      routeId: p.routeId,
      slot: p.slot,
      status: p.status,
      nameJa: p.nameJa,
      nameEn: p.nameEn,
      nameKana: p.nameKana ?? null,
      photoUrl: p.photoUrl ?? null,
      descriptionJa: p.descriptionJa ?? null,
      descriptionEn: p.descriptionEn ?? null,
      historyJa: p.historyJa ?? null,
      historyEn: p.historyEn ?? null,
      statusNoteJa: p.statusNoteJa ?? null,
      statusNoteEn: p.statusNoteEn ?? null,
      lat: p.lat,
      lng: p.lng,
      stampOpen: stampStatusSource({ id: p.id, status: p.status, detached: p.detached, position: p.lat !== null ? p : null, stampFrom: p.stampFrom ?? undefined }).status !== "closed",
    })),
    held: heldSet,
    stampedAt: mine.at,
    routes: detail.routes ?? [],
    toilets: (directory ?? []).filter((d) => d.category === "toilet"),
  });
  // The mounds count to 28 whatever is published, as in the stamp book; any other rally to its own places.
  const moundRally = moundRallyOf((published ?? []).filter((r) => r.id === id));
  const isMounds = moundRally !== undefined;
  const mounds = moundRally ? boundMounds(moundRally, mine.ids, new Set()) : [];
  const total = isMounds ? TOTAL_MOUNDS : rally.total;
  const stamped = isMounds ? mounds.filter((m) => m.state === "held").length : (rally.stamped ?? 0);
  const soon = mounds.filter((m) => m.state === "soon").length;
  const left = total - stamped;
  const done = total > 0 && left === 0;
  // A closed mound names the waypoint its stamp is at: only its course knows that name.
  const away = isMounds ? await Promise.all([...new Set(detail.places.filter((p) => p.stampFrom).map((p) => p.routeId))].map((r) => getRoute(r))) : [];
  const spots = new Map(away.flatMap((r) => r?.spots ?? []).map((s) => [s.id, s]));
  // A rally of one course is that course's badge.
  const course = detail.kind === "course" && detail.courses.length === 1 ? routes.find((r) => r.id === detail.courses[0]!.routeId) : undefined;
  const order = course?.order;
  const next = done ? undefined : pages.find((p) => p.state === "next");
  const canStampHere = !done && detail.places.some((p) => p.lat !== null && !offersNoStamp(p.status) && !heldSet.has(p.id));
  const medal = { number: order ?? total, showNumber: order !== undefined, done, stamped, total };
  const count = (big: string) => (
    <p className="text-xl tabular-nums text-muted">
      <strong className={`${big} leading-none text-accent`}>{stamped}</strong> / {total}
    </p>
  );

  return (
    <RallyBook pages={pages}>
      {/* A phone: one column. A wide screen: how far along on the left, staying in view, where a place opens too; the stamps on the right. */}
      <div className="flex flex-col gap-4 px-4 pt-2 wide:pt-0">
        <BackLink href="/rallies">
          <Trans>スタンプラリー</Trans>
        </BackLink>
        <div className="flex flex-col gap-7 wide:grid wide:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] wide:items-start wide:gap-x-10">
          <div className="flex min-w-0 flex-col gap-7 wide:sticky wide:top-4 wide:has-[#rally-book-side:not(:empty)]:max-h-[calc(100dvh-2rem)] wide:has-[#rally-book-side:not(:empty)]:overflow-y-auto">
            <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <div>
                {order !== undefined ? (
                  <p className="text-lg font-bold text-muted">
                    <Trans>コース{order}</Trans>
                  </p>
                ) : null}
                <h1 className="font-serif text-3xl font-bold leading-snug text-accent">{name}</h1>
              </div>
              {isMounds && !done ? count("text-4xl") : null}
              {isSoon(rally) ? (
                <p className="w-full text-xl font-bold text-muted">
                  <Trans>準備中</Trans>
                </p>
              ) : isMounds && !done ? (
                <div className="w-full pt-1">
                  <Bar stamped={stamped} total={total} label={i18n._(msg`スタンプの進捗`)} />
                </div>
              ) : null}
            </header>

            {done ? (
              <section className={`${bookPaper} flex flex-col items-center gap-3 px-5 py-7 text-center`}>
                <Medal {...medal} className="h-44 w-auto" />
                <p className="font-serif text-3xl font-bold text-accent">
                  <Trans>コンプリート！</Trans>
                </p>
                <p className="text-lg font-bold text-balance">
                  <Trans>全{total}か所のスタンプを獲得しました。</Trans>
                </p>
                {finishedAt ? (
                  <p className="text-lg text-muted">
                    <Trans>達成日</Trans> <time dateTime={finishedAt}>{new Intl.DateTimeFormat(i18n.locale === "ja" ? "ja-JP" : "en-US", { dateStyle: "long", timeZone: SITE.timeZone }).format(new Date(finishedAt))}</time>
                  </p>
                ) : null}
                {viewer.signedIn ? <CertificateButton title={name} total={total} locale={i18n.locale} /> : null}
              </section>
            ) : isMounds || isSoon(rally) ? null : (
              <section className="flex items-center gap-5">
                <Medal {...medal} className="h-32 w-auto shrink-0" />
                <div className="flex flex-col gap-1">
                  {count("text-6xl")}
                  <p className="text-xl font-bold">{course ? <Trans>あと{left}か所でバッジ獲得</Trans> : <Trans>あと{left}か所</Trans>}</p>
                </div>
              </section>
            )}

            <section className="flex flex-col gap-3">
              {canStampHere ? <RallyNearbyStamp places={detail.places} held={held} locale={i18n.locale} rallyName={name} /> : null}
              <div className="flex items-center gap-3">
                <Link
                  href={course ? `/routes/${course.id}` : next ? `/map?route=${encodeURIComponent(next.routeId)}&stop=${encodeURIComponent(next.id)}` : "/map"}
                  className={buttonStyle("secondary", "lg", "flex flex-1")}
                >
                  {course ? <Trans>コースを見る</Trans> : <Trans>地図で見る</Trans>}
                </Link>
                <BookmarkButton id={rally.id} compact noteAtEnd />
              </div>
            </section>

            <div id={BOOK_SIDE_ID} className="peer hidden empty:hidden wide:block" />
            {next && !isMounds ? (
              <section className="flex flex-col gap-3 wide:peer-[:not(:empty)]:hidden">
                <h2 className={bookHeading}>
                  <Trans>次のスポット</Trans>
                </h2>
                <Link href={`/spots/${next.id}`} data-stop={next.id} className="flex flex-col gap-2.5 no-underline">
                  <span className="relative block aspect-[3/2] overflow-hidden rounded-lg">
                    <RoutePhoto src={next.photoUrl} alt="" />
                  </span>
                  <span className="flex items-center justify-between gap-3 text-xl font-bold">
                    <Localized value={pickText(i18n.locale, next.nameJa, next.nameEn)} tag={false} />
                    <ChevronIcon />
                  </span>
                </Link>
              </section>
            ) : null}
          </div>

          {pages.length > 0 ? (
            <section className="@container flex min-w-0 flex-col gap-4">
              <h2 className={bookHeading}>{isMounds ? <Trans>公開中の経塚</Trans> : <Trans>スタンプ</Trans>}</h2>
              {isMounds ? <MoundSheets pages={pages} spots={spots} locale={i18n.locale} /> : <StampGrid stops={pages} locale={i18n.locale} />}
              {soon > 0 ? (
                <p className="text-lg text-muted">
                  <Trans>その他の{soon}か所は準備中です。</Trans>
                </p>
              ) : null}
            </section>
          ) : null}
        </div>
      </div>
    </RallyBook>
  );
}
