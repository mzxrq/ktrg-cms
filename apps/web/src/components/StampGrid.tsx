import Link from "next/link";
import { useLingui } from "@lingui/react/macro";
import { pickText } from "@/lib/content";
import type { TrailStop } from "@/lib/rally-trail";
import { nameOnly } from "@/lib/stamp-book";
import { Seal } from "./Seal";

/**
 * The stamps of one rally: a seal for each place with its number and name, opening that place (RallyBook takes `data-stop`).
 * Never by colour alone: stamped is a filled seal, the next one a thick ring with the word 次, the rest a dashed outline.
 */
export function StampGrid({ stops, locale }: { stops: readonly TrailStop[]; locale: string }) {
  const { t } = useLingui();
  return (
    // Two to a row on a phone for English names: their long words break in a third of it.
    <ol className={`grid gap-x-3.5 gap-y-6 @[34rem]:grid-cols-4 @[56rem]:grid-cols-6 ${locale === "ja" ? "grid-cols-3" : "grid-cols-2 @[24rem]:grid-cols-3"}`}>
      {stops.map((s) => {
        if (s.number === null) return null; // offers no stamp
        const name = pickText(locale, s.nameJa, s.nameEn);
        const strong = s.state === "stamped" || s.state === "next";
        return (
          <li key={s.id} className="min-w-0">
            <Link href={`/spots/${s.id}`} data-stop={s.id} className="flex flex-col items-center gap-2 no-underline">
              <Seal state={s.state === "stamped" ? "stamped" : s.state === "next" ? "next" : "empty"} number={s.number} plate={false} rough className="aspect-square w-full max-w-[8.25rem]" />
              <span className={`w-full text-center text-base leading-snug text-balance wrap-break-word ${strong ? "font-bold" : ""}`}>
                <span className="block tabular-nums text-muted">{s.number}</span>
                <span lang={name?.lang}>{nameOnly(name?.text ?? s.nameJa)}</span>
                {s.state === "next" ? (
                  <span className="block text-accent">{t`次`}</span>
                ) : s.state === "closed" ? (
                  <span className="block text-muted">{t`閉鎖中`}</span>
                ) : (
                  <span className="sr-only"> {s.state === "stamped" ? t`獲得済み` : t`未獲得`}</span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
