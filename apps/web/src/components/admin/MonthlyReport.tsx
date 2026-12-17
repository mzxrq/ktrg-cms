"use client";

import { useEffect, useState, type ReactNode } from "react";
import { I18nProvider } from "@lingui/react";
import type { MonthlyReport as Report } from "@ktrg/api"; // type only: nothing from the API is bundled
import { useLingui } from "@lingui/react/macro";
import { BIZ_UDPGothic } from "next/font/google";
import { useOtherI18n } from "./useOtherI18n";
import { pick } from "@/lib/admin/lists/config";
import { useAgeRangeNames, useGenderNames } from "@/components/auth/AboutYou";
import { axisTicks, countryName, niceMax, regionName } from "@/lib/admin/visits";
import { ChartScrubber } from "./ChartScrubber";
import { calendarWeeks, firstYearOf, monthDays, percent, periodIndex, periods, pivot, stackByDay, type Period } from "@/lib/admin/report";

// The monthly report in its own formal layout (the user, 2026-12-16: the organisation's sample PDF set the contents, not the
// look): a cover, a page of key figures, then numbered sections, one per printed page, with ruled tables and ※ notes.
// Charts are plain SVG in the site's colour tokens; the browser's Print / Save as PDF makes the PDF.

/** Who the report is for, on the cover, in its own official names (the user, 2026-12-16). */
const ORGANISATION = { ja: "一般財団法人奈良遺跡文化財保存活性化財団", en: "Nara Kofun & Heritage Foundation", th: "มูลนิธิอนุรักษ์และส่งเสริมมรดกทางวัฒนธรรมและโบราณสถานนารา" };
// The report's own face: a universal-design (UD) Japanese font made for documents (the user, 2026-12-16), so a copy prints
// the same on any computer. Built into the site's own files by next/font: nothing is fetched from Google by the browser.
const reportFont = BIZ_UDPGothic({ weight: ["400", "700"], subsets: ["latin"], display: "swap", fallback: ["BIZ UDPGothic", "Hiragino Sans", "Noto Sans JP", "Meiryo", "sans-serif"] });

const COLORS = ["var(--color-ruri)", "var(--color-goal)", "var(--color-moss)", "var(--color-brand)", "var(--color-accent)", "var(--color-muted)"];
// Ruled tables as in printed reports: a heavy rule above and below the heading row and under the totals, light lines
// between rows, no lines down.
const cell = "border-b border-line/50 px-2 py-1.5";
const head = "border-b-2 border-ink/70 px-2 py-1.5 text-left font-bold";
const footCell = "border-y-2 border-ink/70 px-2 py-1.5 font-bold";
// The calendar keeps its grid: a day is a box.
const box = "border border-line/60 px-1.5 py-1";

/** A numbered section: its own page on paper, ※ notes at its foot. `no` null: an unnumbered one (the key figures). */
function Section({ no, title, notes, children }: { no: number | null; title: string; notes?: string[]; children: ReactNode }) {
  return (
    // On paper a plain block, not a flex column: Chrome can draw a block it pushes to the next page over that page's content
    // when the block sits in a flex column (the notes over a table, 2026-12-16).
    <section className="flex flex-col gap-5 print:block print:break-before-page print:space-y-5">
      <header className="flex items-baseline gap-4 border-b border-ink/40 pb-2">
        {no === null ? null : <span className="text-2xl font-bold tabular-nums text-accent">{String(no).padStart(2, "0")}</span>}
        <h2 className="text-2xl font-bold tracking-wide">{title}</h2>
      </header>
      {children}
      {notes?.length ? (
        <div className="flex flex-col gap-0.5 border-t border-line/60 pt-2 text-sm text-muted print:break-inside-avoid">
          {notes.map((n) => (
            <p key={n}>※ {n}</p>
          ))}
        </div>
      ) : null}
    </section>
  );
}

/** One headline number of the key-figures page. */
function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex flex-col gap-1 border-l-4 border-brand/70 py-1 pl-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="text-3xl font-bold tabular-nums leading-none">{value}</p>
      {note ? <p className="text-sm text-muted">{note}</p> : null}
    </div>
  );
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-base">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block size-3 rounded-sm" style={{ background: i.color }} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

const W = 800;
const H = 240;
const dayLabel = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

type Series = { label: string; color: string; values: number[] };

/**
 * The scale on the left and the days below, shared by the line and bar charts. Pointing at (or tapping, or arrowing to) a
 * day shows its values; `xOf` is where day i sits in the drawing's 0..W.
 */
function Frame({ days, max, label, series, xOf, children }: { days: string[]; max: number; label: string; series: Series[]; xOf: (i: number) => number; children: ReactNode }) {
  const ticks = axisTicks(max);
  const points = days.map((d, i) => ({ at: (xOf(i) / W) * 100, title: dayLabel(d), rows: series.map((s) => ({ label: s.label, color: s.color, value: (s.values[i] ?? 0).toLocaleString() })) }));
  return (
    <figure className="flex flex-col gap-1">
      <div className="flex gap-2">
        <div aria-hidden="true" className="flex h-[240px] flex-col justify-between text-right text-sm tabular-nums text-muted">
          {ticks.map((t) => (
            <span key={t} className="-my-2 leading-4">
              {t.toLocaleString()}
            </span>
          ))}
        </div>
        <ChartScrubber label={label} points={points} className="h-[240px]">
          <svg aria-hidden="true" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-full w-full overflow-visible">
            {ticks.map((t) => (
              <line key={t} x1="0" x2={W} y1={H - (t / max) * H} y2={H - (t / max) * H} stroke="var(--color-line)" strokeOpacity="0.35" vectorEffect="non-scaling-stroke" />
            ))}
            {children}
          </svg>
        </ChartScrubber>
      </div>
      <div aria-hidden="true" className="ml-8 flex justify-between text-sm tabular-nums text-muted">
        {days.filter((_, i) => i % 5 === 0).map((d) => (
          <span key={d}>{dayLabel(d)}</span>
        ))}
      </div>
    </figure>
  );
}

function LineChart({ days, series, label }: { days: string[]; series: Series[]; label: string }) {
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
  const x = (i: number) => (days.length > 1 ? (i / (days.length - 1)) * W : W / 2);
  const y = (v: number) => H - (v / max) * H;
  return (
    <>
      <Frame days={days} max={max} label={label} series={series} xOf={x}>
        {series.map((s) => (
          <g key={s.label}>
            <polyline points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {s.values.map((v, i) => (
              <circle key={i} cx={x(i)} cy={y(v)} r="3.5" fill={s.color} vectorEffect="non-scaling-stroke" />
            ))}
          </g>
        ))}
      </Frame>
      <Legend items={series} />
    </>
  );
}

function StackedBars({ days, keys, byDay, label }: { days: string[]; keys: { label: string; color: string }[]; byDay: number[][]; label: string }) {
  const max = niceMax(Math.max(1, ...byDay.map((v) => v.reduce((a, b) => a + b, 0))));
  const slot = W / Math.max(1, days.length);
  const series = keys.map((k, ki) => ({ ...k, values: byDay.map((d) => d[ki] ?? 0) }));
  return (
    <>
      <Frame days={days} max={max} label={label} series={series} xOf={(i) => (i + 0.5) * slot}>
        {byDay.map((values, i) => {
          let top = H;
          return values.map((v, k) => {
            const h = (v / max) * H;
            top -= h;
            return v > 0 ? <rect key={`${i}-${k}`} x={i * slot + slot * 0.15} y={top} width={slot * 0.7} height={h} fill={keys[k]!.color} /> : null;
          });
        })}
      </Frame>
      <Legend items={keys} />
    </>
  );
}

/** A pie with each slice's count written on it (as the sample report). */
function Pie({ slices, label }: { slices: { label: string; color: string; n: number }[]; label: string }) {
  const [active, setActive] = useState<number | null>(null);
  const total = slices.reduce((a, s) => a + s.n, 0);
  if (total === 0) return null;
  const R = 100;
  // Each slice starts where the ones before it end, from twelve o'clock.
  const starts = slices.map((_, i) => -Math.PI / 2 + (slices.slice(0, i).reduce((a, s) => a + s.n, 0) / total) * Math.PI * 2);
  return (
    <figure className="flex flex-col items-center gap-2">
      <svg role="group" aria-label={label} viewBox="-110 -110 220 220" className="size-64" onPointerLeave={() => setActive(null)}>
        {slices.map((s, i) => {
          const angle = starts[i]!;
          const a = (s.n / total) * Math.PI * 2;
          const [x0, y0, x1, y1] = [Math.cos(angle) * R, Math.sin(angle) * R, Math.cos(angle + a) * R, Math.sin(angle + a) * R];
          const mid = angle + a / 2;
          const path = s.n === total ? <circle r={R} fill={s.color} /> : <path d={`M0 0 L${x0} ${y0} A${R} ${R} 0 ${a > Math.PI ? 1 : 0} 1 ${x1} ${y1} Z`} fill={s.color} stroke="var(--color-paper)" strokeWidth="1" />;
          return (
            <g
              key={s.label}
              role="img"
              tabIndex={0}
              aria-label={`${s.label} ${s.n.toLocaleString()} (${percent(s.n, total)})`}
              onPointerEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              opacity={active === null || active === i ? 1 : 0.35}
              className="cursor-pointer outline-none transition-opacity focus-visible:[&>*:first-child]:stroke-ink focus-visible:[&>*:first-child]:[stroke-width:3]"
            >
              {path}
              {s.n / total >= 0.04 ? (
                <text x={Math.cos(mid) * R * 0.6} y={Math.sin(mid) * R * 0.6} textAnchor="middle" dominantBaseline="middle" className="fill-paper text-[11px] font-bold">
                  {s.n}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      <p aria-hidden="true" className="min-h-7 text-lg font-bold tabular-nums print:hidden">
        {active === null ? null : `${slices[active]!.label} ${slices[active]!.n.toLocaleString()} (${percent(slices[active]!.n, total)})`}
      </p>
      <Legend items={slices} />
    </figure>
  );
}

/**
 * Each day's number as a calendar under a chart (Sunday first), so a printed copy can be read exactly. Days after `until`
 * (the rest of this month) are left blank.
 */
function DayCalendar({ month, values, until, label }: { month: string; values: Map<string, number>; until: string; label: string }) {
  const { i18n } = useLingui();
  const weekday = new Intl.DateTimeFormat(i18n.locale, { weekday: "short", timeZone: "UTC" });
  // 2023-01-01 was a Sunday: the week's names in the reader's language, Sunday first.
  const names = Array.from({ length: 7 }, (_, i) => weekday.format(new Date(Date.UTC(2023, 0, 1 + i))));
  return (
    <table className="w-full table-fixed border-collapse text-sm">
      <caption className="sr-only">{label}</caption>
      <thead>
        <tr>
          {names.map((n) => (
            <th key={n} scope="col" className={`${box} bg-surface text-center font-bold`}>
              {n}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {calendarWeeks(month).map((week, i) => (
          <tr key={i}>
            {week.map((d, j) => (
              <td key={j} className={`${box} h-12 align-top`}>
                {d ? (
                  <div className="flex flex-col">
                    <span className="text-xs text-muted">{Number(d.slice(8, 10))}</span>
                    <span className="text-right text-base font-bold tabular-nums">{d <= until ? (values.get(d) ?? 0).toLocaleString() : ""}</span>
                  </div>
                ) : null}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** `small`: many number columns (a year by month), in a smaller size so they fit the page width. */
function Table({ headers, rows, foot, numeric = [], small = false }: { headers: string[]; rows: ReactNode[][]; foot?: ReactNode[]; numeric?: number[]; small?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className={`w-full border-collapse border-t-2 border-ink/70 ${small ? "text-sm" : "text-base"}`}>
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th key={h} scope="col" className={`${head} whitespace-nowrap ${numeric.includes(i) ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className={`${cell} ${numeric.includes(j) ? "whitespace-nowrap text-right tabular-nums" : ""}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {foot ? (
          <tfoot>
            <tr>
              {foot.map((c, j) => (
                <td key={j} className={`${footCell} ${numeric.includes(j) ? "whitespace-nowrap text-right tabular-nums" : ""}`}>
                  {c}
                </td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}

/**
 * The report with its own language switch, so a Japanese and an English copy can be printed without changing the admin's
 * language. Everything inside, labels, month names, number formats and place names, follows the report's language.
 */
export function MonthlyReportIn({ report, adminLocale, controls }: { report: Report; adminLocale: string; /** The month picker: shares the row, the language on the right (below it on a narrow screen). */ controls: ReactNode }) {
  const { t } = useLingui();
  const adminLang = adminLocale === "en" ? "en" : "ja";
  const [lang, setLang] = useState<"ja" | "en">(adminLang);
  const other = useOtherI18n(adminLang, lang);
  const body = (
    <div lang={lang}>
      <MonthlyReport report={report} />
    </div>
  );
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 print:hidden">
        {controls}
        <div role="group" aria-labelledby="report-lang" className="flex flex-col gap-1">
          <span id="report-lang" className="text-base font-bold">
            {t`レポートの言語`}
          </span>
          <div className="flex gap-2">
            {/* Each button is a language's own name, never translated. */}
            {(["ja", "en"] as const).map((l) => (
              <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)} className="tap-target rounded-full border border-line px-5 text-base font-bold aria-pressed:bg-selected aria-pressed:text-on-selected">
                {l === "ja" ? "日本語" : "English"}
              </button>
            ))}
          </div>
        </div>
      </div>
      {lang === adminLang ? body : other ? <I18nProvider i18n={other}>{body}</I18nProvider> : <p role="status" className="text-lg">{t`読み込み中`}</p>}
    </div>
  );
}

function MonthlyReport({ report }: { report: Report }) {
  const { t, i18n } = useLingui();
  // A saved PDF is named after the page title: while printing (the button or Ctrl+P), the report's name and month.
  const fileName = t`葛城修験 月次レポート ${new Intl.DateTimeFormat(i18n.locale, { year: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${report.month}-01T00:00:00Z`))}`;
  useEffect(() => {
    let before = document.title;
    const start = () => {
      before = document.title;
      document.title = fileName;
    };
    const end = () => {
      document.title = before;
    };
    window.addEventListener("beforeprint", start);
    window.addEventListener("afterprint", end);
    return () => {
      window.removeEventListener("beforeprint", start);
      window.removeEventListener("afterprint", end);
    };
  }, [fileName]);
  const ageNames = useAgeRangeNames();
  const genderNames = useGenderNames();
  const year = Number(report.month.slice(0, 4));
  const monthNumber = Number(report.month.slice(5, 7));
  // This month so far: the charts stop at the day the report was made, not at the empty end of the month.
  const inProgress = report.madeOn.startsWith(report.month);
  const days = monthDays(report.month).filter((d) => d <= report.madeOn);
  const longDate = new Intl.DateTimeFormat(i18n.locale, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
  const monthName = (m: number) => new Intl.DateTimeFormat(i18n.locale, { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(year, m - 1, 1)));
  const periodName = (p: Period) => (p.kind === "before" ? t`${p.year}年まで` : p.kind === "quarter" ? `${p.year} Q${p.q}` : monthName(p.m));
  const noAnswer = t`未回答`;
  const rest = t`その他`;
  const consent = t`アクセス数は、アクセス解析に同意した方のみの集計です。`;
  const g = report.ga4;
  /** A place's name in the report's language. */
  const nameOf = (p: { name: string | null; nameEn: string | null }): string | null => {
    if (i18n.locale === "en" && p.nameEn) return p.nameEn;
    return p.name;
  };
  const unknown = t`不明`;
  /**
   * One row's place as "country / region / city" in the report's language. A part may be empty (our counts: an opted-out
   * visitor, or no trusted location) or GA4's literal "(not set)".
   */
  const placeLabel = (country: string, region: string, city: string): string => {
    const known = [country, region, city].filter((part) => (part !== "") && (part !== "(not set)"));
    return known.length > 0 ? known.join(" / ") : unknown;
  };
  // Views per day, by region and per place are our own counts (every visitor, the same as アクセス解析); GA4 adds what only it
  // knows. One source per number, every month.
  const own = report.own;
  const ownNote = t`ページビューは、サイト独自の集計です。同意の有無にかかわらず、すべての閲覧を数えています（人数ではなく、ページが開かれた回数です）。`;
  const viewTotal = own.daily.reduce((a, v) => a + v.views, 0);

  const ga4Missing =
    g.status === "ok" ? null : (
      <p role="status" className="rounded-lg border border-line bg-surface px-4 py-3 text-lg">
        {g.status === "off" ? t`Google アナリティクスが未連携のため表示できません。` : t`Google アナリティクスからデータを取得できませんでした。時間をおいて再度お試しください。`}
      </p>
    );

  const stacks = (rows: { day: string; key: string; views: number }[], name: (k: string) => string) => {
    const s = stackByDay(rows, days, 6, rest);
    const keys = s.keys.map((k, i) => ({ label: k.key === rest ? rest : name(k.key), color: COLORS[i % COLORS.length]!, n: k.total }));
    return { keys, byDay: s.byDay.map((d) => d.values) };
  };

  const ages = [...report.ages].sort((a, b) => (a.key === null ? 1 : b.key === null ? -1 : Object.keys(ageNames).indexOf(a.key) - Object.keys(ageNames).indexOf(b.key)));
  const genders = [...report.genders].sort((a, b) => (a.key === null ? 1 : b.key === null ? -1 : Object.keys(genderNames).indexOf(a.key) - Object.keys(genderNames).indexOf(b.key)));
  const userTotal = report.ages.reduce((a, r) => a + r.users, 0);
  const columns = periods(year, firstYearOf([...report.signups, ...report.stamps].map((s) => s.month), year));
  const stampTable = pivot(report.stamps.map((s) => ({ id: s.spotId, name: nameOf(s), month: s.month, n: s.stamps })), columns.length, (m) => periodIndex(m, columns), t`（名前なし）`);
  const signupCells = columns.map((_, i) => report.signups.filter((s) => periodIndex(s.month, columns) === i).reduce((a, s) => a + s.users, 0));

  return (
    // On screen a sheet of paper, so the preview looks like the print.
    <article data-report className={`flex flex-col gap-16 rounded-sm bg-paper p-6 shadow-sm ring-1 ring-line sm:p-12 print:block print:rounded-none print:p-0 print:shadow-none print:ring-0 ${reportFont.className}`}>
      {/* The cover: its own page on paper. */}
      <header className="flex min-h-[36rem] flex-col justify-between gap-12 border-t-8 border-brand pt-12 print:h-[92vh]">
        <div className="flex flex-col gap-5">
          <p className="text-lg tracking-[0.3em] text-muted">{t`葛城修験`}</p>
          <h1 className="text-4xl font-bold leading-tight">{t`ユーザー利用統計レポート`}</h1>
          <p className="text-2xl">
            {new Intl.DateTimeFormat(i18n.locale, { year: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(year, monthNumber - 1, 1)))}
            {inProgress ? <span className="ml-3 text-lg text-muted">{t`（集計中）`}</span> : null}
          </p>
        </div>
        <div className="flex flex-col gap-10">
          <dl className="grid w-fit grid-cols-[auto_1fr] gap-x-10 gap-y-2 border-t border-ink/40 pt-6 text-lg">
            <dt className="text-muted">{t`対象期間`}</dt>
            <dd>{longDate.formatRange(new Date(`${days[0]}T00:00:00Z`), new Date(`${days.at(-1) ?? days[0]}T00:00:00Z`))}</dd>
            <dt className="text-muted">{t`作成日`}</dt>
            <dd>{longDate.format(new Date(`${report.madeOn}T00:00:00Z`))}</dd>
          </dl>
          <p className="border-t border-ink/40 pt-4 text-right text-lg font-bold">{pick(ORGANISATION, i18n.locale)}</p>
        </div>
      </header>

      <Section no={null} title={t`概要`} notes={[ownNote, consent]}>
        <div className="grid grid-cols-2 gap-x-8 gap-y-6 md:grid-cols-3">
          <Figure label={t`ページビュー`} value={viewTotal.toLocaleString()} note={t`サイト独自の集計`} />
          <Figure label={t`1日あたりのページビュー`} value={Math.round(viewTotal / Math.max(1, days.length)).toLocaleString()} note={t`${days.length}日間`} />
          <Figure label={t`新規登録ユーザー`} value={(report.signups.find((x) => x.month === report.month)?.users ?? 0).toLocaleString()} note={t`アカウントを作成した参加者`} />
          <Figure label={t`スタンプ獲得数`} value={report.stamps.filter((x) => x.month === report.month).reduce((a, x) => a + x.stamps, 0).toLocaleString()} />
          {g.status === "ok" ? (
            <>
              <Figure label={t`新規ユーザー`} value={g.visitors.reduce((a, v) => a + v.new, 0).toLocaleString()} />
              <Figure label={t`再訪問ユーザー`} value={g.visitors.reduce((a, v) => a + v.returning, 0).toLocaleString()} />
            </>
          ) : null}
        </div>
      </Section>

      {/* One source per page: a chart, the calendar and two notes would run onto a second sheet. */}
      <Section no={1} title={t`日別のページビュー`} notes={[ownNote]}>
        <LineChart days={days} label={t`日別のページビュー`} series={[{ label: t`ページビュー`, color: COLORS[0]!, values: days.map((d) => own.daily.find((v) => v.day === d)?.views ?? 0) }]} />
        <DayCalendar month={report.month} values={new Map(own.daily.map((v) => [v.day, v.views]))} until={report.madeOn} label={t`日別のページビュー`} />
      </Section>

      <Section no={2} title={t`日別の新規ユーザーと再訪問ユーザー`} notes={g.status === "ok" ? [consent] : undefined}>
        {g.status === "ok" ? (
          <LineChart
            days={days}
            label={t`日別の新規ユーザーと再訪問ユーザー`}
            series={[
              { label: t`新規ユーザー`, color: COLORS[0]!, values: days.map((d) => g.visitors.find((v) => v.day === d)?.new ?? 0) },
              { label: t`再訪問ユーザー`, color: COLORS[1]!, values: days.map((d) => g.visitors.find((v) => v.day === d)?.returning ?? 0) },
            ]}
          />
        ) : ga4Missing}
      </Section>

      {(["devices", "browsers"] as const).map((part) => {
        const title = part === "devices" ? t`デバイス別アクセス数` : t`ブラウザ別アクセス数`;
        const note = part === "devices" ? t`本グラフは各ページのアクセスをデバイス別にグラフ化して表示しているものです。` : t`本グラフは各ページのアクセスをブラウザ別にグラフ化して表示しているものです。`;
        const no = part === "devices" ? 3 : 4;
        if (g.status !== "ok") return <Section key={part} no={no} title={title}>{ga4Missing}</Section>;
        const s = stacks(g[part], (k) => (part === "devices" ? k.toUpperCase() : k));
        return (
          <Section key={part} no={no} title={title} notes={[note, consent]}>
            <StackedBars days={days} keys={s.keys} byDay={s.byDay} label={title} />
            <Pie slices={s.keys} label={title} />
          </Section>
        );
      })}

      <Section no={5} title={t`地域・OS別アクセス解析レポート`} notes={[t`地域別はページビュー（サイト独自の集計）、新規・再訪問ユーザーとOS別は人数（Google アナリティクス）です。`, consent]}>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Table
              headers={[t`国・都道府県・市区町村`, t`ページビュー`, t`割合 (%)`]}
              numeric={[1, 2]}
              rows={own.regions.map((r) => {
                const total = own.regions.reduce((a, x) => a + x.views, 0) + own.hiddenCityViews;
                return [placeLabel(countryName(r.country, i18n.locale), regionName(r.country, r.region, i18n.locale), r.city), r.views.toLocaleString(), percent(r.views, total)];
              })}
            />
            <p className="text-base text-muted">{t`${own.minCityViews}回未満の市区町村は名称を表示せず合算しています（計${own.hiddenCityViews}回）。`}</p>
          </div>
          {g.status === "ok" ? (
            <div className="flex flex-col gap-6">
              <Table
                headers={[t`年`, t`期間`, t`新規ユーザー`, t`再訪問ユーザー`]}
                numeric={[2, 3]}
                rows={Array.from({ length: 12 }, (_, i) => {
                  const m = `${year}-${String(i + 1).padStart(2, "0")}`;
                  const row = g.usersByMonth.find((u) => u.month === m);
                  const future = i + 1 > monthNumber;
                  return [String(year), monthName(i + 1), future ? "-" : (row?.new ?? 0).toLocaleString(), future ? "-" : (row?.returning ?? 0).toLocaleString()];
                })}
              />
              <Table headers={["OS", t`人数`, t`割合 (%)`]} numeric={[1, 2]} rows={g.os.map((o) => [o.key && o.key !== "(not set)" ? o.key : unknown, o.users.toLocaleString(), percent(o.users, g.os.reduce((a, x) => a + x.users, 0))])} />
            </div>
          ) : (
            ga4Missing
          )}
        </div>
      </Section>

      <Section no={6} title={t`場所のページビュー`} notes={[t`場所のページビューは、場所のページが開かれた回数です。スタンプを押さなくても数えられます。`, ownNote]}>
        {(() => {
          const v = pivot(report.placeViews.map((p) => ({ id: p.spotId, name: nameOf(p), month: p.month, n: p.views })), 12, (m) => (m.startsWith(`${year}-`) ? Number(m.slice(5, 7)) - 1 : -1), t`（名前なし）`);
          return (
            <Table
              headers={[t`場所`, ...Array.from({ length: 12 }, (_, i) => monthName(i + 1)), t`計`]}
              numeric={Array.from({ length: 13 }, (_, i) => i + 1)}
              small
              rows={v.rows.map((r) => [r.name, ...r.cells.map((n) => (n ? n.toLocaleString() : "")), r.total.toLocaleString()])}
              foot={[t`合計`, ...v.totals.map((n) => n.toLocaleString()), v.total.toLocaleString()]}
            />
          );
        })()}
      </Section>

      <Section no={7} title={t`登録ユーザー数`} notes={[t`登録ユーザー数は、アカウントを作成した参加者の数です。登録しなくても閲覧できますが、スタンプを集めるには登録が必要です。`]}>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-6">
            <Table headers={[t`年齢層`, t`人数`, t`割合 (%)`]} numeric={[1, 2]} rows={ages.map((a) => [a.key ? (ageNames[a.key as keyof typeof ageNames] ?? a.key) : noAnswer, a.users.toLocaleString(), percent(a.users, userTotal)])} />
            <Table headers={[t`性別`, t`人数`, t`割合 (%)`]} numeric={[1, 2]} rows={genders.map((a) => [a.key ? (genderNames[a.key as keyof typeof genderNames] ?? a.key) : noAnswer, a.users.toLocaleString(), percent(a.users, userTotal)])} />
          </div>
          <Table
            headers={[t`年`, t`期間`, t`新規登録`]}
            numeric={[2]}
            rows={columns.map((p, i) => [p.kind === "before" ? "" : String(p.year), periodName(p), p.kind === "month" && p.m > monthNumber ? "-" : signupCells[i]!.toLocaleString()])}
          />
        </div>
      </Section>

      <Section no={8} title={t`場所別スタンプ獲得数`} notes={[t`スタンプ獲得数は、登録ユーザーが場所でスタンプを押した数です（取り消したものは除きます）。`]}>
        <Table
          headers={[t`場所`, ...columns.map(periodName), t`計`]}
          numeric={Array.from({ length: columns.length + 1 }, (_, i) => i + 1)}
          small
          rows={stampTable.rows.map((r) => [r.name, ...r.cells.map((n) => (n ? n.toLocaleString() : "")), r.total.toLocaleString()])}
          foot={[t`合計`, ...stampTable.totals.map((n) => n.toLocaleString()), stampTable.total.toLocaleString()]}
        />
      </Section>
    </article>
  );
}

/** The month choice: a new month opens at once (the button stays for a browser without scripts). */
export function MonthSelect({ name, defaultValue, className, children }: { name: string; defaultValue: string; className: string; children: ReactNode }) {
  return (
    <select name={name} defaultValue={defaultValue} className={className} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
      {children}
    </select>
  );
}

export function PrintButton() {
  const { t } = useLingui();
  return (
    <button type="button" onClick={() => window.print()} className="tap-target inline-flex items-center rounded-xl bg-brand-strong px-5 text-lg font-bold text-on-brand-strong print:hidden">
      {t`印刷・PDFで保存`}
    </button>
  );
}
