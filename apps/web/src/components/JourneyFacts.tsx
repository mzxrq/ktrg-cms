import { useLingui } from "@lingui/react/macro";
import { walkTime, type JourneyFacts as Facts } from "@/lib/rally-journey";
import { Walker } from "./Walker";

/** Minutes as words: 約1時間30分. */
export function useAboutTime(): (minutes: number) => string {
  const { t } = useLingui();
  return (minutes) => {
    const { hours: h, minutes: m } = walkTime(minutes);
    return h > 0 && m > 0 ? t`約${h}時間${m}分` : h > 0 ? t`約${h}時間` : t`約${m}分`;
  };
}

/**
 * What a visitor who has not started a rally wants to know first: how big the walk is (places, trail length, time), the
 * walker standing at the start of a dotted path, and an invitation. Shown in place of "0 / N, no stamps yet".
 */
export function JourneyFacts({ facts, compact = false }: { facts: Facts; compact?: boolean }) {
  const { t } = useLingui();
  const total = facts.places;
  const about = useAboutTime();
  const timeText = facts.minutes === null ? null : about(facts.minutes);
  // Tiles wrap onto a second line rather than squeeze: English "31 places" or "111.6 km" does not fit a third of a phone.
  const tile = "min-w-[6.5rem] flex-1 rounded-xl bg-paper px-1 py-2 text-center";
  // Wraps at spaces (English "About 64 h 30 min" is wider than a phone tile); a number and its unit are held together
  // by a no-break space in the messages, so they never split across lines.
  const big = "block text-lg font-bold leading-tight tabular-nums";

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-wrap gap-2">
        <li className={tile}>
          <b className={big}>{t`${total}か所`}</b>
          <span className="text-base text-muted">{t`スタンプ`}</span>
        </li>
        {facts.km !== null ? (
          <li className={tile}>
            <b className={big}>{facts.km} km</b>
            <span className="text-base text-muted">{t`総距離`}</span>
          </li>
        ) : null}
        {timeText !== null ? (
          <li className={`${tile} grow-[1.5]`}>
            <b className={big}>{timeText}</b>
            <span className="text-base text-muted">{t`歩行時間`}</span>
          </li>
        ) : null}
      </ul>
      {compact ? null : (
        <>
          {/* The walker at the start of the path; the last stamp waits, dashed, at the other end. */}
          <div aria-hidden="true" className="relative h-10">
            <div className="absolute inset-x-2 top-8.5 border-t-[3px] border-dotted border-line" />
            <Walker className="absolute left-1 top-0 h-9 text-moss" />
            <span className="absolute right-1 top-6.5 size-4 rounded-full border-2 border-dashed border-line" />
          </div>
          <p className="text-lg">{t`最初のスタンプを集めてみましょう。スポットは全${total}か所です。`}</p>
        </>
      )}
    </div>
  );
}
