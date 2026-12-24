import { useLingui } from "@lingui/react/macro";
import { Seal } from "./Seal";
import type { StampState } from "./StampFace";

/** First slot not yet stamped, or undefined when all are. */
export function nextStamp(stamped: ReadonlySet<number>, total: number) {
  for (let n = 1; n <= total; n++) if (!stamped.has(n)) return n;
  return undefined;
}

/**
 * The stamps of one rally, three or more round seals to a row, each with its number. Never by colour alone: stamped is a filled
 * seal, the next one a thick ring with the word 次, the rest a dashed outline.
 */
export function StampGrid({ total, stamped, showNext = true }: { total: number; stamped: ReadonlySet<number>; showNext?: boolean }) {
  const { t } = useLingui();
  const next = showNext ? nextStamp(stamped, total) : undefined; // signed out: no personal "next"

  return (
    <ol className="grid grid-cols-3 gap-3 md:grid-cols-4 wide:grid-cols-5">
      {Array.from({ length: total }, (_, i) => i + 1).map((number) => {
        const state: StampState = stamped.has(number) ? "stamped" : number === next ? "next" : "empty";
        // Spoken by screen readers; the visual slot is hidden from them.
        const status =
          state === "stamped"
            ? t`${number}番 スタンプ済み`
            : state === "next"
              ? t`${number}番 次のスタンプ`
              : t`${number}番 未獲得`;
        return (
          <li key={number} className="flex flex-col items-center gap-1">
            <Seal state={state} number={number} rough className="aspect-square w-full" />
            {state === "next" ? <span aria-hidden="true" className="text-base font-bold text-accent">{t`次`}</span> : null}
            <span className="sr-only">{status}</span>
          </li>
        );
      })}
    </ol>
  );
}
