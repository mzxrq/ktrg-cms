"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { withRemoved } from "@/lib/bookmarks";
import type { RouteSummary } from "@/lib/content";
import { formatDay } from "@/lib/format";
import { pickText } from "@/lib/pick-text";
import { authLink } from "./auth/authUi";
import { buttonStyle } from "./button";
import { BookmarkIcon, ChevronIcon } from "./icons";
import { Bar } from "./RallyViews";
import { RoutePhoto } from "./RoutePhoto";
import { WalkSize } from "./RouteStats";
import { useBookmarks } from "./useBookmarks";

type Rally = { id: string; nameJa: string; nameEn: string | null; total: number; stamped: number | null };
type Post = { id: string; titleJa: string; titleEn: string | null; publishedOn: string };

// The same as StampBook's heading, which a browser component may not import (it reaches lib/content).
const HEADING = "font-serif text-2xl font-bold leading-snug text-accent";
const ROWS = "list-in border-t border-line/60";

/**
 * The saved courses as photo cards, then the rallies and blog posts as rows. A removed one leaves a note in its place with a
 * way to put it back, until the visitor leaves the page (2026-12-24, user: one touch used to lose it).
 */
export function BookmarkList({ locale, signedIn, routes, rallies, posts }: { locale: string; signedIn: boolean; routes: RouteSummary[]; rallies: Rally[]; posts: Post[] }) {
  const { t } = useLingui();
  const { list, set } = useBookmarks();
  const [before, setBefore] = useState<string[]>([]);
  // The one just removed or put back: its new button takes the focus, as the pressed one is gone.
  const [touched, setTouched] = useState<string | null>(null);
  const shown = withRemoved(list, before);

  const remove = (id: string) => {
    setBefore(shown);
    setTouched(id);
    set(list.filter((x) => x !== id));
  };
  const putBack = (id: string) => {
    setTouched(id);
    set(shown.filter((x) => x === id || list.includes(x)));
  };

  // In the order they were saved; one that is no longer published is left out.
  const pick = <T extends { id: string }>(all: T[]) => shown.flatMap((id) => all.find((x) => x.id === id) ?? []);
  const name = (ja: string, en: string | null) => pickText(locale, ja, en)?.text ?? ja;
  const isSoon = (r: RouteSummary) => r.status === "soon" || r.spotCount === 0;
  const courses = pick(routes);
  const open = courses.filter((r) => !isSoon(r));
  const soon = courses.filter(isSoon);
  const savedRallies = pick(rallies);
  const savedPosts = pick(posts);

  const entry = (id: string, title: string, saved: (off: ReactNode) => ReactNode) =>
    list.includes(id) ? (
      saved(
        <button
          type="button"
          autoFocus={touched === id}
          onClick={() => remove(id)}
          aria-label={t`${title}のブックマークを解除`}
          className="tap-target inline-flex w-fit items-center gap-2 text-lg font-bold [&_svg]:size-6"
        >
          <BookmarkIcon filled />
          <Trans>ブックマークを解除</Trans>
        </button>,
      )
    ) : (
      <li key={id} className="my-2 flex flex-col gap-3 self-start rounded-lg bg-surface p-4">
        <p id={`removed-${id}`} className="text-lg leading-8">
          <Trans>「{title}」のブックマークを解除しました。</Trans>
        </p>
        <button type="button" autoFocus={touched === id} aria-describedby={`removed-${id}`} onClick={() => putBack(id)} className={buttonStyle("secondary", "lg", "flex w-full")}>
          <Trans>元に戻す</Trans>
        </button>
      </li>
    );

  const row = (id: string, href: string, title: string, under: ReactNode, label = title) =>
    entry(id, title, (off) => (
      <li key={id} className="border-b border-line/60 pb-1 pt-3">
        <Link href={href} className="tap-target flex items-center justify-between gap-3 [&>svg]:shrink-0">
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-pretty break-words text-xl font-bold leading-snug">{label}</span>
            {under}
          </span>
          <ChevronIcon />
        </Link>
        {off}
      </li>
    ));

  const progress = (stamped: number, total: number) => (
    <span className="flex items-center gap-3">
      <span className="flex-1">
        <Bar stamped={stamped} total={total} label={t`スタンプ ${stamped} / ${total}`} />
      </span>
      <span aria-hidden="true" className="whitespace-nowrap text-lg font-bold tabular-nums">
        <Trans>
          スタンプ {stamped} / {total}
        </Trans>
      </span>
    </span>
  );
  const inPreparation = (
    <span className="text-lg text-muted">
      <Trans>準備中</Trans>
    </span>
  );

  if (courses.length + savedRallies.length + savedPosts.length === 0) {
    return (
      <div className="flex max-w-2xl flex-col gap-6 px-4">
        <section className="state-in flex flex-col gap-3 rounded-lg bg-surface p-5">
          <h2 className="font-serif text-xl font-bold text-accent">
            <Trans>ブックマークはまだありません。</Trans>
          </h2>
          <p className="text-lg leading-8">
            <Trans>コースやラリー、ブログ記事にあるこのボタンを押すと、ここに保存されます。</Trans>
          </p>
          {/* A picture of BookmarkButton, not a button. */}
          <span aria-hidden="true" className="inline-flex min-h-12 w-fit items-center gap-1.5 rounded-full border border-ink bg-paper px-3 text-base font-bold">
            <BookmarkIcon />
            <Trans>ブックマークする</Trans>
          </span>
        </section>
        <Link href="/routes" className={buttonStyle("primary", "lg", "flex")}>
          <Trans>コース一覧を見る</Trans>
        </Link>
      </div>
    );
  }

  return (
    <div className="@container flex flex-col gap-10 px-4">
      {courses.length > 0 ? (
        <section className="flex flex-col gap-3.5">
          <h2 className={HEADING}>
            <Trans>コース</Trans>
          </h2>
          {open.length > 0 ? (
            <ul className="list-in grid gap-6 *:my-0 @[42rem]:grid-cols-2">
              {open.map((r) =>
                entry(r.id, name(r.nameJa, r.nameEn), (off) => (
                  <li key={r.id} className="flex min-w-0 flex-col self-start overflow-hidden rounded-lg border border-line/60">
                    <Link href={`/routes/${r.id}`} className="group block focus-visible:-outline-offset-4">
                      <span className="relative block aspect-video">
                        <RoutePhoto src={r.photoUrl} alt="" focus={r.photoFocus} />
                        <span className="absolute left-3 top-3 rounded-full bg-brand-strong px-3 py-1 text-base font-bold tabular-nums text-on-brand-strong">
                          <Trans>コース{r.order}</Trans>
                        </span>
                      </span>
                      <span className="block px-4 pb-3.5 pt-4">
                        <span className="flex items-center justify-between gap-3 [&>svg]:shrink-0">
                          <span className="min-w-0 text-pretty text-2xl font-bold leading-snug group-hover:underline">{name(r.nameJa, r.nameEn)}</span>
                          <ChevronIcon />
                        </span>
                        <WalkSize route={{ ...r, elevationGainM: null }} />
                        <span className="mt-3 block">{progress(r.stampedCount ?? 0, r.spotCount)}</span>
                      </span>
                    </Link>
                    <div className="mx-4 border-t border-line/60 py-1">{off}</div>
                  </li>
                )),
              )}
            </ul>
          ) : null}
          {soon.length > 0 ? (
            <ul className={ROWS}>
              {soon.map((r) => {
                const title = name(r.nameJa, r.nameEn);
                return row(r.id, `/routes/${r.id}`, title, inPreparation, `${t`コース${r.order}`} ${title}`);
              })}
            </ul>
          ) : null}
        </section>
      ) : null}

      <div className={savedRallies.length > 0 && savedPosts.length > 0 ? "grid gap-10 @[42rem]:grid-cols-2 @[42rem]:gap-6" : "contents"}>
        {savedRallies.length > 0 ? (
          <section className="flex min-w-0 flex-col gap-3.5">
            <h2 className={HEADING}>
              <Trans>スタンプラリー</Trans>
            </h2>
            <ul className={ROWS}>{savedRallies.map((r) => row(r.id, `/rallies/${r.id}`, name(r.nameJa, r.nameEn), r.total === 0 ? inPreparation : progress(r.stamped ?? 0, r.total)))}</ul>
          </section>
        ) : null}
        {savedPosts.length > 0 ? (
          <section className="flex min-w-0 flex-col gap-3.5">
            <h2 className={HEADING}>
              <Trans>ブログ</Trans>
            </h2>
            <ul className={ROWS}>
              {savedPosts.map((p) => row(p.id, `/blog/${p.id}`, name(p.titleJa, p.titleEn), <span className="text-lg text-muted">{formatDay(locale, p.publishedOn)}</span>))}
            </ul>
          </section>
        ) : null}
      </div>

      {signedIn ? null : (
        <section className="flex max-w-2xl flex-col gap-3.5 rounded-lg bg-surface p-5">
          <p className="text-lg leading-8">
            <Trans>ブックマークは、お使いのブラウザにのみ保存されています。アカウントを登録すると、機種変更後も引き継げます。</Trans>
          </p>
          <Link href="/register" className={buttonStyle("secondary", "lg", "flex")}>
            <Trans>新規登録</Trans>
          </Link>
          <p className="flex flex-wrap items-center gap-x-2 text-lg">
            <Trans>登録済みの方は</Trans>
            <Link href="/login" className={authLink}>
              <Trans>ログイン</Trans>
            </Link>
          </p>
        </section>
      )}
    </div>
  );
}
