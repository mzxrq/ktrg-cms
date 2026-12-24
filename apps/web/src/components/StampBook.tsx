import Link from "next/link";
import type { ReactNode } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { buttonStyle } from "@/components/button";
import { ChevronIcon } from "@/components/icons";
import { Localized } from "@/components/Localized";
import { Medal } from "@/components/Medal";
import { RoutePhoto } from "@/components/RoutePhoto";
import { Seal } from "@/components/Seal";
import { StampElsewhere } from "@/components/SideWord";
import { StatusWord } from "@/components/StatusWord";
import { pickText, type SpotListItem } from "@/lib/content";
import { TOTAL_MOUNDS } from "@/lib/rally";
import type { BookPage as PlacePage } from "@/lib/rally-book";
import { CHAPTERS, kanjiDate, kanjiNumber, nameOnly, whereOf, type Mound } from "@/lib/stamp-book";

// The visitor's stamp book (納経帳), /rallies: what they have collected and what is left. The courses' own figures (distance,
// time) stay on /routes (2026-12-24, user: the two pages had become the same).

const heading = "font-serif text-2xl font-bold leading-snug text-accent";
const EARNED = "/stamps/stamp-earned.svg";
const NOT_EARNED = "/stamps/stamp-not-earned.svg";

/** The mounds' own seal (public/stamps). */
// eslint-disable-next-line @next/next/no-img-element -- fixed artwork from /public
export const MoundSeal = ({ held, className }: { held: boolean; className: string }) => <img src={held ? EARNED : NOT_EARNED} alt="" className={`${held ? "-rotate-3" : ""} ${className}`} />;

/** A sheet of the book: paper with the sheets under it showing at its foot. */
const paper = "rounded-lg border border-line bg-paper shadow-[0_2px_0_var(--color-surface),0_4px_0_-1px_var(--color-line),0_10px_24px_rgb(0_0_0/0.12)]";
const sheet = `flex flex-row-reverse justify-between px-5 py-7 ${paper}`;
const down = "[text-orientation:upright] [writing-mode:vertical-rl]";

const dayOf = (iso: string, locale: string) => new Intl.DateTimeFormat(locale === "ja" ? "ja-JP" : "en-US", { month: "long", day: "numeric", timeZone: "Asia/Tokyo" }).format(new Date(iso));

/** The latest stamp as a page of the book, written in Japanese down the page as a temple writes it; another language has the name again under it. */
export function BookPage({ spot, at, mound, courseJa, order, locale }: { spot: SpotListItem; at: string; mound: Mound | undefined; courseJa: string; order: number; locale: string }) {
  const { t } = useLingui();
  const title = mound?.chapter ?? nameOnly(spot.nameJa);
  const name = pickText(locale, spot.nameJa, spot.nameEn);
  const label = name?.text ?? spot.nameJa;
  return (
    <section aria-label={t`最新のスタンプ`} className="flex flex-col gap-3">
      <Link href={`/spots/${spot.id}`} aria-label={`${label} ${dayOf(at, locale)}`} className={`${sheet} h-[25.5rem] no-underline`}>
        <span lang="ja" aria-hidden="true" className="flex max-h-full flex-row-reverse gap-2.5">
          <span className={`${down} text-lg text-muted`}>{mound ? `葛城二十八宿　第${kanjiNumber(mound.number)}番` : courseJa}</span>
          <span className={`${down} max-h-full font-serif font-bold leading-tight text-ink ${title.length <= 8 ? "text-4xl" : title.length <= 11 ? "text-3xl" : "text-2xl"}`}>{title}</span>
        </span>
        <span data-stamp="" aria-hidden="true" className="flex min-w-0 max-w-[13rem] flex-1 items-center px-1">
          {spot.stampImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- an admin-chosen picture from the photo host, shown as it is
            <img src={spot.stampImageUrl} alt="" className="aspect-square w-full object-contain" />
          ) : mound ? (
            <MoundSeal held className="aspect-square w-full" />
          ) : (
            <Seal state="stamped" number={order} rough className="aspect-square w-full" />
          )}
        </span>
        <span lang="ja" aria-hidden="true" className={`${down} self-end text-lg text-muted`}>
          {kanjiDate(at)}
        </span>
      </Link>
      {locale === "ja" ? null : (
        <p aria-hidden="true" className="text-lg">
          <span className="font-bold">{label}</span> <span className="text-muted">{dayOf(at, locale)}</span>
        </p>
      )}
    </section>
  );
}

/** Before the first stamp: an empty page, how a stamp is collected, and the way to the map. */
export function EmptyBook({ signIn }: { signIn: ReactNode }) {
  const steps = [<Trans key="1">スタンプスポットを訪れる</Trans>, <Trans key="2">近くで「スタンプを押す」をタップ</Trans>, <Trans key="3">納経帳に印が残る</Trans>];
  return (
    <>
      <div lang="ja" aria-hidden="true" className={`${sheet} min-h-[21rem] items-center`}>
        <p className={`${down} font-serif text-4xl font-bold leading-tight`}>最初の一印を</p>
        <MoundSeal held={false} className="aspect-square w-[62%] max-w-[14rem]" />
      </div>
      <section className="flex flex-col gap-5">
        <h2 className="font-serif text-xl font-bold leading-relaxed">
          <Trans>歩いて訪れた場所のスタンプが、あなたの納経帳に残ります。</Trans>
        </h2>
        <ol className="flex flex-col gap-3.5">
          {steps.map((step, i) => (
            <li key={i} className="flex items-center gap-3.5 text-lg">
              <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-strong font-bold tabular-nums text-paper">
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
        <Link href="/map" className={buttonStyle("primary", "lg", "flex w-full")}>
          <Trans>地図でスポットを探す</Trans>
        </Link>
        {signIn}
      </section>
    </>
  );
}

/** How many stamps, and the place to go to next. */
export function BookTally({ count, next, locale }: { count: number; next: SpotListItem | undefined; locale: string }) {
  return (
    <section className="flex flex-col gap-3">
      <p className="text-xl font-bold">
        <Trans>
          これまでに <strong className="text-[2.5rem] leading-none tabular-nums text-accent">{count}</strong> 個のスタンプ
        </Trans>
      </p>
      {next ? (
        <Link href={`/spots/${next.id}`} className="tap-target flex items-center justify-between gap-3 border-y border-line/60 py-2.5 no-underline">
          <span className="flex min-w-0 flex-col">
            <span className="text-base text-muted">
              <Trans>次のスポット</Trans>
            </span>
            <span className="text-xl font-bold leading-snug">
              <Localized value={pickText(locale, next.nameJa, next.nameEn)} tag={false} />
            </span>
          </span>
          <ChevronIcon />
        </Link>
      ) : null}
    </section>
  );
}

/** The heart of the book: all 28 mounds at their own numbers, those not published yet too, so the whole pilgrimage is there to see. */
export function MoundPages({ mounds, name, href }: { mounds: readonly Mound[]; name: ReactNode; href: string }) {
  const { t } = useLingui();
  const words = { held: t`獲得済み`, open: t`未獲得`, closed: t`閉鎖中`, soon: t`準備中` };
  const blank = "rounded-full border border-line/30 bg-surface";
  const legend = [
    { word: words.held, mark: <MoundSeal held className="size-8" /> },
    { word: words.open, mark: <MoundSeal held={false} className="size-8" /> },
    { word: words.soon, mark: <span className={`${blank} size-6`} /> },
  ];
  return (
    <section className="@container flex flex-col gap-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={heading}>
          <Link href={href} className="tap-target inline-flex items-center gap-1 no-underline">
            {name}
            <ChevronIcon />
          </Link>
        </h2>
        <p className="shrink-0 text-lg tabular-nums text-muted">
          <strong className="text-3xl leading-none text-accent">{mounds.filter((m) => m.state === "held").length}</strong> / {TOTAL_MOUNDS}
        </p>
      </div>
      <p className="text-lg leading-relaxed">
        <Trans>法華経二十八品を一品ずつ納めたと伝わる、28の経塚をめぐります。</Trans>
      </p>
      <ul aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1.5 text-base">
        {legend.map(({ word, mark }) => (
          <li key={word} className="flex items-center gap-1.5">
            {mark}
            {word}
          </li>
        ))}
      </ul>
      <ol className="mt-1.5 grid grid-cols-4 gap-x-2 gap-y-4 @[36rem]:grid-cols-7">
        {mounds.map(({ number, chapter, state, id }) => {
          const seal = (
            <>
              <span data-stamp={state === "held" ? "" : undefined} aria-hidden="true" className="grid size-[4.75rem] place-items-center">
                {state === "soon" ? <span className={`${blank} size-[3.75rem]`} /> : <MoundSeal held={state === "held"} className="size-full" />}
              </span>
              <span className={`text-center text-base leading-snug text-balance ${id ? "font-bold" : "text-muted"}`}>
                <span className="block tabular-nums">{number}</span>
                <span lang="ja">{chapter}</span>
                {state === "closed" ? <span className="block text-muted">{words.closed}</span> : <span className="sr-only"> {words[state]}</span>}
              </span>
            </>
          );
          const box = "flex min-w-0 flex-col items-center gap-1";
          return (
            <li key={number} className="min-w-0">
              {id ? (
                <Link href={`/spots/${id}`} className={`${box} no-underline`}>
                  {seal}
                </Link>
              ) : (
                <div className={box}>{seal}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The mounds published so far, each a page of the book: photo, seal, number and chapter, and for a closed one why, and where its stamp is. */
export function MoundSheets({ pages, spots, locale }: { pages: readonly PlacePage[]; /** The same places as their course has them: they name the waypoint. */ spots: ReadonlyMap<string, SpotListItem>; locale: string }) {
  const { t } = useLingui();
  return (
    <ul className="grid grid-cols-1 gap-6 @[44rem]:grid-cols-2">
      {pages.map((p) => {
        const chapter = CHAPTERS[(p.slot ?? 0) - 1] ?? "";
        const name = pickText(locale, p.nameJa, p.nameEn);
        const label = name?.text ?? p.nameJa;
        const where = whereOf(label, chapter);
        const held = p.state === "stamped";
        const note = held ? null : pickText(locale, p.statusNoteJa, p.statusNoteEn);
        const spot = spots.get(p.id);
        return (
          <li key={p.id} className="max-w-md">
            <Link href={`/spots/${p.id}`} data-stop={p.id} className={`${paper} flex h-full flex-row-reverse gap-3.5 px-4 py-5 no-underline`}>
              <span lang="ja" aria-hidden="true" className="flex min-h-68 shrink-0 flex-row-reverse gap-1.5">
                <span className={`${down} text-base text-muted`}>第{kanjiNumber(p.slot ?? 0)}番</span>
                <span className={`${down} font-serif text-3xl font-bold leading-tight`}>{chapter}</span>
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-2.5">
                <span className="relative block pb-10">
                  <span className="relative block aspect-[3/2] overflow-hidden rounded">
                    <RoutePhoto src={p.photoUrl} alt="" />
                  </span>
                  <span className={`absolute inset-x-0 bottom-0 mx-auto size-26 ${held ? "" : "rounded-full bg-paper"}`}>
                    <MoundSeal held={held} className="size-full" />
                  </span>
                </span>
                <span lang={name?.lang} className="text-lg font-bold leading-snug wrap-break-word">
                  {nameOnly(label)}
                  {where ? <span className="block text-base font-normal text-muted">{where}</span> : null}
                </span>
                <span className="flex flex-col gap-1 text-base text-balance">
                  {held ? (
                    <span className="font-bold text-moss">
                      {t`獲得済み`} {p.stampedAt ? dayOf(p.stampedAt, locale) : null}
                    </span>
                  ) : p.status === "open" ? (
                    <span className="text-muted">{t`未獲得`}</span>
                  ) : (
                    <StatusWord status={p.status} />
                  )}
                  {note ? <span lang={note.lang}>{note.text}</span> : null}
                  {spot && !held ? <StampElsewhere item={spot} locale={locale} className="font-bold" /> : null}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export interface BookRow {
  id: string;
  href: string;
  /** The course's number on its badge; left out for a rally that is not one course. */
  number?: number;
  nameJa: string;
  nameEn: string | null;
  stamped: number;
  total: number;
  /** Its places in order, held or not. */
  slots: readonly boolean[];
}

/** One row to a course: its badge, how many are left, and its seals once there is one. No distance and no time: those are the course list's. */
export function BookRows({ rows, locale }: { rows: readonly BookRow[]; locale: string }) {
  return (
    <ul className="divide-y divide-line/60 border-y border-line/60">
      {rows.map((r) => {
        const done = r.total > 0 && r.stamped >= r.total;
        const left = r.total - r.stamped;
        return (
          <li key={r.id} className="@container flex flex-col gap-3.5 py-4">
            <Link href={r.href} className="tap-target flex items-center gap-3.5 no-underline">
              <Medal number={r.number ?? r.total} showNumber={r.number !== undefined} done={done} stamped={r.stamped} total={r.total} className="h-[4.5rem] w-auto shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-xl font-bold leading-snug">
                  <Localized value={pickText(locale, r.nameJa, r.nameEn)} tag={false} />
                </span>
                <span className="flex flex-wrap gap-x-4 text-lg text-muted">
                  <span className="tabular-nums">
                    {r.stamped} / {r.total}
                  </span>
                  {done ? <Trans>獲得済み</Trans> : r.stamped > 0 ? <Trans>あと{left}か所</Trans> : null}
                </span>
              </span>
              <ChevronIcon />
            </Link>
            {r.stamped > 0 ? (
              <ul aria-hidden="true" className="grid grid-cols-6 gap-2 @[34rem]:grid-cols-12">
                {r.slots.map((held, i) => (
                  <li key={i}>
                    <Seal state={held ? "stamped" : "empty"} number={i + 1} plate={false} className="aspect-square w-full" />
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

const SHOWN = 4;

/** Photos of the places stamped, newest first: four, and the rest on a tap. */
export function RecentStamps({ stamps, locale }: { stamps: readonly { place: SpotListItem; at: string }[]; locale: string }) {
  const grid = (list: typeof stamps) => (
    <ul className="grid grid-cols-2 gap-x-3.5 gap-y-5">
      {list.map(({ place, at }) => {
        const name = pickText(locale, place.nameJa, place.nameEn);
        return (
          <li key={place.id} className="min-w-0">
            <Link href={`/spots/${place.id}`} className="flex flex-col gap-1.5 no-underline">
              <span className="relative block aspect-[4/3] overflow-hidden rounded-lg">
                <RoutePhoto src={place.photoUrl ?? null} alt="" />
              </span>
              <span lang={name?.lang} className="text-lg font-bold leading-snug">
                {nameOnly(name?.text ?? place.nameJa)}
              </span>
              <time dateTime={at} className="text-base text-muted">
                {dayOf(at, locale)}
              </time>
            </Link>
          </li>
        );
      })}
    </ul>
  );
  return (
    <section className="flex flex-col gap-3.5">
      <h2 className={heading}>
        <Trans>最近のスタンプ</Trans>
      </h2>
      {grid(stamps.slice(0, SHOWN))}
      {stamps.length > SHOWN ? (
        <details className="group flex flex-col">
          <summary className="tap-target flex w-fit cursor-pointer list-none items-center gap-1 text-lg font-bold text-accent underline underline-offset-4 group-open:hidden [&::-webkit-details-marker]:hidden">
            <Trans>すべてのスタンプを見る</Trans>
            <span className="rotate-90">
              <ChevronIcon />
            </span>
          </summary>
          <div className="pt-2">{grid(stamps.slice(SHOWN))}</div>
        </details>
      ) : null}
    </section>
  );
}

export { down as bookDown, heading as bookHeading, paper as bookPaper };
