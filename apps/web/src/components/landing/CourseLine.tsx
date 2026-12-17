import { Fragment } from "react";
import Link from "next/link";
import { Trans } from "@lingui/react/macro";
import { buttonStyle } from "@/components/button";
import { NameRuby } from "@/components/Ruby";
import { PlaceLine } from "@/components/PlaceLine";
import { RoutePill } from "@/components/RoutePill";
import type { RouteSummary } from "@/lib/content";
import { lineRows } from "@/lib/landing-story";
import { municipalityName } from "@/lib/municipalities";
import { pickText } from "@/lib/pick-text";
import { TOTAL_ROUTES } from "@/lib/rally";

// The line diagram (路線図) of the courses: one brand line down the left with a station dot per row. A published course is
// its RoutePill beside a filled dot; courses not ready fold to the first and last number of each run beside a hollow dot.
// Drawn in one column about 40rem wide, also on a desk: the pills need that width for their photos.
const dot = "absolute -left-8 top-1/2 size-4 -translate-y-1/2 rounded-full";
const badge = "badge-pattern grid size-8 shrink-0 place-items-center rounded-full bg-line/25 text-lg font-bold tabular-nums text-muted";

function SoonRow({ order }: { order: number }) {
  return (
    <li className="relative flex min-h-12 items-center gap-3">
      <span aria-hidden="true" className={`${dot} border-2 border-brand bg-paper`} />
      <span className={badge}>{order}</span>
      <span className="rounded-full bg-line/25 px-2 text-base font-bold text-muted">
        <Trans>準備中</Trans>
      </span>
    </li>
  );
}

export function CourseLine({ routes, locale }: { routes: RouteSummary[]; locale: string }) {
  return (
    <div className="mx-auto flex w-full max-w-[40rem] flex-col gap-5 px-5 @[42rem]:px-10">
      <ol className="relative flex flex-col gap-3 pl-10">
        <span aria-hidden="true" className="absolute inset-y-0 left-[calc(1rem-1px)] w-0.5 bg-brand" />
        {lineRows(routes).map((row) => {
          if (row.kind === "soon") {
            const { first, last } = row;
            return (
              <Fragment key={first.id}>
                  <SoonRow order={first.order} />
                  {last.order - first.order > 1 ? (
                    <li aria-hidden="true" className="relative h-8">
                      <span className="absolute -left-8 top-1/2 flex w-4 -translate-y-1/2 flex-col items-center gap-1 bg-paper py-1">
                        <span className="size-1 rounded-full bg-brand" />
                        <span className="size-1 rounded-full bg-brand" />
                        <span className="size-1 rounded-full bg-brand" />
                      </span>
                    </li>
                  ) : null}
                  {last.id !== first.id ? <SoonRow order={last.order} /> : null}
              </Fragment>
            );
          }
          const route = row.route;
          return (
            <li key={route.id} className="relative grid">
              <span aria-hidden="true" className={`${dot} bg-brand`} />
              <Link href={`/routes/${route.id}`} className="block h-full rounded-lg hover:opacity-95 focus-visible:outline-offset-4">
                <RoutePill
                  route={route}
                  name={<NameRuby title={pickText(locale, route.nameJa, route.nameEn)} reading={route.nameKana} />}
                  place={route.prefecture || route.municipalities.length > 0 ? <PlaceLine prefecture={route.prefecture} place={municipalityName(locale, route.municipalities)} locale={locale} /> : null}
                  photo={route.photoUrl}
                  focus={route.photoFocus}
                />
              </Link>
            </li>
          );
        })}
      </ol>
      <Link href="/routes" className={buttonStyle("secondary", "lg", "flex w-full @[34rem]:w-fit")}>
        <Trans>全{TOTAL_ROUTES}コースを見る</Trans>
      </Link>
    </div>
  );
}
