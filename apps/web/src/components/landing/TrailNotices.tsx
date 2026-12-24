import Link from "next/link";
import { CheckOfficial } from "@/components/CheckOfficial";
import { Trans } from "@lingui/react/macro";
import { ChevronIcon, ClosedIcon } from "@/components/icons";
import { Localized } from "@/components/Localized";
import { pickText } from "@/lib/pick-text";
import { daysBetween, formatDay, japanDay, isWebUrl } from "@/lib/format";
import { noticeHref } from "@/lib/notice-link";
import type { TrailNotice } from "@/lib/notices";

const BellIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" />
    <path d="M10 21h4" />
  </svg>
);

const link = "tap-target inline-flex w-fit items-center gap-1 text-lg font-bold text-accent underline underline-offset-4 [&>svg]:shrink-0";

/** The course a notice is about, as listRoutes gives it. */
export type NoticeCourses = ReadonlyMap<string, { order: number; name: string }>;

function Checked({ notice, locale }: { notice: TrailNotice; locale: string }) {
  const checked = formatDay(locale, notice.verifiedOn);
  const age = daysBetween(notice.verifiedOn, japanDay(new Date().toISOString()));
  return age === 0 ? <Trans>確認日：{checked}（今日）</Trans> : <Trans>確認日：{checked}（{age}日前）</Trans>;
}

/** Until when, and the text with the line breaks it was typed with. */
function NoticeText({ notice, locale }: { notice: TrailNotice; locale: string }) {
  const until = notice.expiresOn ? formatDay(locale, notice.expiresOn) : null;
  return (
    <>
      {until ? (
        <p className="text-lg font-bold">
          <Trans>{until}まで</Trans>
        </p>
      ) : null}
      <p className="whitespace-pre-line text-lg leading-8">
        <Localized value={pickText(locale, notice.bodyJa, notice.bodyEn)} tag={false} />
      </p>
    </>
  );
}

/** Where to read more: our own article, the official page it came from, and the course it is about. */
function NoticeLinks({ notice, locale, courses }: { notice: TrailNotice; locale: string; courses?: NoticeCourses }) {
  const href = noticeHref(notice);
  const source = pickText(locale, notice.sourceNameJa, notice.sourceNameEn);
  const course = notice.routeId ? courses?.get(notice.routeId) : undefined;
  return (
    <>
      {href ? (
        <Link href={href} className={link}>
          <Trans>詳しく読む</Trans>
          <ChevronIcon size={20} />
        </Link>
      ) : null}
      {isWebUrl(notice.sourceUrl) ? (
        <a href={notice.sourceUrl} target="_blank" rel="noopener noreferrer" className={link}>
          <Trans>出典：{source?.text ?? notice.sourceNameJa}</Trans>
          <ChevronIcon size={20} />
        </a>
      ) : null}
      {course ? (
        <Link href={`/routes/${notice.routeId}`} className={link}>
          <span>
            <Trans>コース{course.order}</Trans> {course.name}
          </span>
          <ChevronIcon size={20} />
        </Link>
      ) : null}
    </>
  );
}

/** A closure on /notices: never folded, so nobody has to tap to learn that the way is shut (2026-12-24, user). */
export function ClosureCard({ notice, locale, courses }: { notice: TrailNotice; locale: string; courses: NoticeCourses }) {
  return (
    <article className="overflow-hidden rounded-lg border-2 border-danger">
      <p className="flex items-center gap-2 bg-danger px-4 py-2 text-lg font-bold text-paper">
        <ClosedIcon size={20} />
        <Trans>通行止め</Trans>
      </p>
      <div className="flex flex-col gap-3.5 px-4 pb-3 pt-4">
        <h2 className="text-balance text-2xl font-bold leading-snug text-ink">
          <Localized value={pickText(locale, notice.titleJa, notice.titleEn)} />
        </h2>
        <NoticeText notice={notice} locale={locale} />
        <div className="flex flex-col gap-1.5 border-t border-line/60 pt-3">
          <p className="text-base text-muted">
            <Checked notice={notice} locale={locale} />
          </p>
          <NoticeLinks notice={notice} locale={locale} courses={courses} />
        </div>
      </div>
    </article>
  );
}

/**
 * One row per notice: the title and how old it is (always in sight, CLAUDE.md), and a tap opens the rest. A closure wears a
 * red mark with the word on it, not the colour alone. `<details>` needs no script, so it also opens on a saved page. With `courses` (/notices, which
 * carries the official-site line at its top) a row links to its course instead of repeating that line.
 */
export function NoticeRows({ notices, locale, courses }: { notices: TrailNotice[]; locale: string; courses?: NoticeCourses }) {
  return (
    <ul className="divide-y divide-line">
      {notices.map((n) => (
        <li key={n.id}>
          <details className="group">
            <summary className="tap-target flex cursor-pointer list-none items-center justify-between gap-3 py-2 [&::-webkit-details-marker]:hidden">
              <span className="flex min-w-0 flex-col gap-1">
                {n.closure ? (
                  <span className="inline-flex w-fit items-center gap-1 rounded bg-danger px-2 py-0.5 text-base font-bold text-paper">
                    <ClosedIcon size={18} />
                    <Trans>通行止め</Trans>
                  </span>
                ) : null}
                <span className="text-lg font-bold leading-snug">
                  <Localized value={pickText(locale, n.titleJa, n.titleEn)} />
                </span>
                <span className="text-base text-muted">
                  <Checked notice={n} locale={locale} />
                </span>
              </span>
              <span className="shrink-0 text-muted transition-transform group-open:rotate-90">
                <ChevronIcon size={22} />
              </span>
            </summary>
            <div className="flex flex-col gap-2 pb-4">
              <NoticeText notice={n} locale={locale} />
              <NoticeLinks notice={n} locale={locale} courses={courses} />
              {courses ? null : (
                <p className="text-base text-muted">
                  <CheckOfficial />
                </p>
              )}
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}

/**
 * News from the trail, as a small strip: closures and hazards, each dated, with where it came from. `limit` keeps the
 * home page short; the rest are on /notices. Renders nothing when there are none: an empty block would only worry
 * people, and we never invent one.
 */
export function TrailNotices({ notices, locale, limit, className = "mx-4" }: { notices: TrailNotice[]; locale: string; limit?: number; className?: string }) {
  if (notices.length === 0) return null;
  return (
    <section className={`${className} rounded-lg bg-surface px-4 py-2`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-accent">
          <BellIcon />
          <Trans>お知らせ</Trans>
        </h2>
        {limit !== undefined ? (
          <Link href="/notices" className="tap-target inline-flex items-center text-base font-bold text-accent underline">
            <Trans>すべて見る</Trans>
          </Link>
        ) : null}
      </div>
      <NoticeRows notices={limit === undefined ? notices : notices.slice(0, limit)} locale={locale} />
    </section>
  );
}
