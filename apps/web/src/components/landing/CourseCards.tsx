import Link from "next/link";
import { Trans } from "@lingui/react/macro";
import { AdminOnlyBadge } from "@/components/AdminOnlyBadge";
import { ChevronIcon, PinIcon } from "@/components/icons";
import { Localized } from "@/components/Localized";
import { PlaceLine } from "@/components/PlaceLine";
import { stopName } from "@/components/RouteJourney";
import { RoutePhoto } from "@/components/RoutePhoto";
import { WalkSize } from "@/components/RouteStats";
import { NameRuby } from "@/components/Ruby";
import type { RouteSummary } from "@/lib/content";
import { municipalityName } from "@/lib/municipalities";
import { pickText } from "@/lib/pick-text";
import { TOTAL_ROUTES } from "@/lib/rally";
import type { TrailStop } from "@/lib/route-stops";

/** Where each course's walk begins, by course id (page.tsx reads it from the course itself). */
export type CourseStarts = Record<string, TrailStop>;

/** The courses that can be walked now, each with a large photo, its size and where it starts; `skip` leaves out the one shown above. */
export function CourseCards({ routes, starts = {}, hooks = {}, skip, locale }: { routes: RouteSummary[]; starts?: CourseStarts; hooks?: Record<string, string | null>; skip?: string; locale: string }) {
  const ready = routes.filter((r) => r.status === "ready" && r.id !== skip).sort((a, b) => a.order - b.order);
  // One course alone lies across the page, its photo beside its words, instead of leaving half the row empty.
  const alone = ready.length === 1;
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-5 @[42rem]:px-10">
      <ul className="grid gap-8 @[42rem]:grid-cols-2">
        {ready.map((route) => (
          <li key={route.id} className={`grid border-b border-line pb-5 ${alone ? "@[42rem]:col-span-2" : ""}`}>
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
                  <WalkSize route={{ ...route, elevationGainM: null }} />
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
                </span>
                <span className="shrink-0">
                  <ChevronIcon />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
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
