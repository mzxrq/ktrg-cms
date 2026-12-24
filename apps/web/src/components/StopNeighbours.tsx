import Link from "next/link";
import { useLingui } from "@lingui/react/macro";
import { RoutePhoto } from "@/components/RoutePhoto";
import { pickText } from "@/lib/pick-text";
import type { TrailStop } from "@/lib/route-stops";

const itemOf = (stop: TrailStop) => (stop.type === "stamp" ? stop.spot : stop.point);

/** The stops before and after this one on the walk, with how long it takes to get there. */
export function StopNeighbours({ before, after, minutesBefore, minutesAfter, locale }: { before: TrailStop | null; after: TrailStop | null; minutesBefore: number | null; minutesAfter: number | null; locale: string }) {
  const { t } = useLingui();
  const cards = [
    { stop: before, word: t`前のスポット`, minutes: minutesBefore },
    { stop: after, word: t`次のスポット`, minutes: minutesAfter },
  ];
  return (
    <ul className="grid grid-cols-2 gap-3">
      {cards.map(({ stop, word, minutes }, i) => {
        if (!stop) return null;
        const item = itemOf(stop);
        const name = pickText(locale, item.nameJa, item.nameEn);
        return (
          // The next stop stays on the right when it is alone (at the start of the walk).
          <li key={item.id} data-stop={item.id} className={i === 1 ? "col-start-2" : ""}>
            <Link href={`/spots/${item.id}`} className="flex h-full flex-col overflow-hidden rounded-lg bg-surface no-underline hover:bg-line/20">
              <span className="relative block aspect-[3/2] w-full">
                <RoutePhoto src={item.photoUrl ?? null} alt="" />
              </span>
              <span className="flex flex-col gap-1 p-3">
                <span className="text-base text-muted">{word}</span>
                <span lang={name?.lang} className="text-lg font-bold leading-snug text-accent">
                  {name?.text ?? item.nameJa}
                </span>
                {minutes !== null ? <span className="text-base tabular-nums">{t`約${minutes}分`}</span> : null}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
