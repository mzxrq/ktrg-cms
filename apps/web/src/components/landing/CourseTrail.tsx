import Link from "next/link";
import { Trans } from "@lingui/react/macro";
import { ChevronIcon } from "@/components/icons";
import type { RouteSummary } from "@/lib/content";
import { sealPoints, stageLine } from "@/lib/journey";
import { TOTAL_ROUTES } from "@/lib/rally";
import { nodeState } from "@/lib/ribbon";
import { RIDGE_HEIGHT, RIDGE_WIDTH, ridgePath } from "@/lib/ridge";

/** Every course as a dot on the trail's line, filled once a stamp is held there. The dots stand evenly along it, as the seals do in Journey.tsx: an order, not a map. */
export function CourseTrail({ routes, current }: { routes: RouteSummary[]; /** The course being walked, when one is under way. */ current?: RouteSummary }) {
  const line = stageLine(ridgePath(routes));
  const inOrder = [...routes].sort((a, b) => a.order - b.order);
  const at = sealPoints(line.points, inOrder.length);
  return (
    <section aria-labelledby="home-trail" className="flex flex-col gap-3">
      <h2 id="home-trail" className="text-2xl font-bold text-accent">
        <Trans>全{TOTAL_ROUTES}コース</Trans>
      </h2>
      {current ? (
        <p className="text-lg">
          <Trans>現在、コース{current.order}を歩いています。</Trans>
        </p>
      ) : null}
      <div aria-hidden="true" className="relative mx-3 mb-8 mt-3 h-24 @[42rem]:h-32">
        <svg viewBox={`0 0 ${RIDGE_WIDTH} ${RIDGE_HEIGHT}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <path d={line.d} fill="none" stroke="var(--color-line)" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
        {inOrder.map((route, i) => {
          const [x, y] = at[i] ?? [0, 0];
          const state = nodeState({ status: route.status, stamped: route.stampedCount, total: route.spotCount });
          const walked = state === "inProgress" || state === "complete";
          return (
            <span key={route.id} className="absolute" style={{ left: `${(x / RIDGE_WIDTH) * 100}%`, top: `${(y / RIDGE_HEIGHT) * 100}%` }}>
              <span className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${state === "soon" ? "size-2 border border-line bg-paper" : walked ? "size-5 bg-brand-strong" : "size-5 border-3 border-brand-strong bg-paper"}`} />
              {state === "soon" ? null : <span className="absolute top-4 -translate-x-1/2 whitespace-nowrap text-base font-bold tabular-nums">{route.order}</span>}
            </span>
          );
        })}
      </div>
      <Link href="/routes" className="tap-target inline-flex w-fit items-center gap-1 text-lg font-bold text-accent underline underline-offset-4">
        <Trans>コース一覧を見る</Trans>
        <ChevronIcon />
      </Link>
    </section>
  );
}
