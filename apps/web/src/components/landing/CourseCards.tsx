import Link from "next/link";
import { Trans, useLingui } from "@lingui/react/macro";
import { AdminOnlyBadge } from "@/components/AdminOnlyBadge";
import { ChevronIcon, PinIcon, StampIcon } from "@/components/icons";
import { Localized } from "@/components/Localized";
import { PlaceLine } from "@/components/PlaceLine";
import { stopName } from "@/components/RouteJourney";
import { RoutePhoto } from "@/components/RoutePhoto";
import { RouteStats, WalkSize } from "@/components/RouteStats";
import { NameRuby } from "@/components/Ruby";
import type { RouteSummary } from "@/lib/content";
import { municipalityName } from "@/lib/municipalities";
import { pickText } from "@/lib/pick-text";
import { TOTAL_ROUTES } from "@/lib/rally";
import type { TrailStop } from "@/lib/route-stops";

/** Where each course's walk begins, by course id (page.tsx reads it from the course itself). */
export type CourseStarts = Record<string, TrailStop>;

type Cards = { routes: RouteSummary[]; starts?: CourseStarts; hooks?: Record<string, string | null>; locale: string };

/** Courses as large cards: photo, name, why to walk it, its size and where it starts. `full` (the course list) adds the two levels and the stamps. */
export function CourseCardList({ routes, starts = {}, hooks = {}, locale, full = false }: Cards & { full?: boolean }) {
  const { t } = useLingui();
  // One course alone lies across the page, its photo beside its words, instead of leaving half the row empty.
  const alone = routes.length === 1;
  const stampWords = ({ spotCount, stampedCount }: RouteSummary) => (stampedCount === null ? t`スタンプスポット ${spotCount}か所` : t`スタンプ ${stampedCount} / ${spotCount}`);
  return (
    <ul className="grid gap-8 @[42rem]:grid-cols-2">
      {routes.map((route) => (
        <li key={route.id} className={`grid min-w-0 grid-cols-[minmax(0,1fr)] border-b border-line pb-5 ${alone ? "@[42rem]:col-span-2" : ""}`}>
          <Link href={`/routes/${route.id}`} className={`group flex flex-col gap-3 focus-visible:outline-offset-4 ${alone ? "@[42rem]:grid @[42rem]:grid-cols-2 @[42rem]:items-center @[42rem]:gap-8" : ""}`}>
            <span className="relative block aspect-[16/9] overflow-hidden rounded-lg">
              <RoutePhoto src={route.photoUrl} alt="" focus={route.photoFocus} />
              <span className="absolute left-3 top-3 rounded-full bg-brand-strong px-3 py-1 text-base font-bold tabular-nums text-on-brand-strong">
                <Trans>コース{route.order}</Trans>
              </span>
            </span>
            <span className="flex items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block text-2xl font-bold leading-snug group-hover:underline">
                  <NameRuby title={pickText(locale, route.nameJa, route.nameEn)} reading={route.nameKana} />
                </span>
                {hooks[route.id] ? <span className="mt-1 block text-lg leading-relaxed">{hooks[route.id]}</span> : null}
                {route.adminOnly ? <AdminOnlyBadge /> : null}
                {full ? (
                  <span className="mt-3 block">
                    <RouteStats route={route} line />
                  </span>
                ) : (
                  <WalkSize route={{ ...route, elevationGainM: null }} />
                )}
                <span className="mt-2 flex items-start gap-1.5 text-lg leading-snug text-muted">
                  <span aria-hidden="true" className="mt-0.5 shrink-0 text-brand [&_svg]:size-5">
                    <PinIcon />
                  </span>
                  <span className="min-w-0">
                    {starts[route.id] ? (
                      <Trans>
                        <Localized value={stopName(starts[route.id]!, locale)} tag={false} />から出発
                      </Trans>
                    ) : (
                      <PlaceLine prefecture={route.prefecture} place={municipalityName(locale, route.municipalities)} locale={locale} />
                    )}
                  </span>
                </span>
                {full && route.spotCount > 0 ? (
                  <span className="mt-2 flex items-center gap-1.5 text-lg font-bold tabular-nums">
                    <span aria-hidden="true" className="shrink-0 text-brand [&_svg]:size-5">
                      <StampIcon />
                    </span>
                    {stampWords(route)}
                  </span>
                ) : null}
              </span>
              <span className="shrink-0">
                <ChevronIcon />
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The home page's courses that can be walked now, with a link to the whole list; `skip` leaves out the one shown above. */
export function CourseCards({ routes, starts, hooks, skip, locale }: Cards & { skip?: string }) {
  const ready = routes.filter((r) => r.status === "ready" && r.id !== skip).sort((a, b) => a.order - b.order);
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-5 @[42rem]:px-10">
      <CourseCardList routes={ready} starts={starts} hooks={hooks} locale={locale} />
      <div>
        {routes.some((r) => r.status === "soon") ? (
          <p className="text-lg">
            <Trans>その他のコースは準備中です。</Trans>
          </p>
        ) : null}
        <Link href="/routes" className="tap-target inline-flex items-center gap-1 text-lg font-bold text-accent underline underline-offset-4">
          <Trans>全{TOTAL_ROUTES}コースを見る</Trans>
          <ChevronIcon />
        </Link>
      </div>
    </div>
  );
}
