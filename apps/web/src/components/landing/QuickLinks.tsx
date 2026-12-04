import Link from "next/link";
import { useId } from "react";
import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { buttonStyle } from "@/components/button";
import { DocumentIcon, InfoIcon, ListIcon, MountainIcon } from "@/components/icons";

/** The Katsuragi Shugen story on the Agency for Cultural Affairs' Japan Heritage portal (checked 2026-12-04; only the Japanese page could be checked). */
export const JAPAN_HERITAGE_URL = "https://japan-heritage.bunka.go.jp/ja/stories/story099/";

// A tablet or desktop: plain words in the bar above the banner, underlined in brand red on hover (2026-12-04, user: buttons
// there looked heavy). A phone: a 2 x 2 grid of buttons under the banner.
const text =
  "tap-target inline-flex items-center px-2 text-lg font-bold underline decoration-transparent decoration-2 underline-offset-8 transition-colors hover:decoration-brand-strong focus-visible:decoration-brand-strong";
// The phone's buttons: a brand-red icon before each word, on the warmer surface, so the grid does not read as four blank boxes
// (2026-12-04, user: "more life").
const grid = "flex w-full justify-start gap-2.5 whitespace-nowrap px-4 [&_svg]:size-6 [&_svg]:shrink-0";
const button = buttonStyle("secondary", "sm", `${grid} border-line bg-surface [&_svg]:text-brand-strong`);
// On the dark ground (the journey's story chapter under the banner): light words, a faint light fill, the plain brand red for
// the icons (about 3.5:1 on night; brand is for icons, never for words).
const nightButton = `tap-target inline-flex items-center rounded-xl border border-on-night/40 bg-on-night/10 text-base font-bold text-on-night hover:bg-on-night/20 ${grid} [&_svg]:text-brand`;

/**
 * The home page's quick access (2026-12-04, user): about, guides, blog and all pages; the bar also links the Japan Heritage
 * portal (on a phone that link is in the official links near the end of the page, Landing.tsx). `hasBlog`: with posts
 * published the blog link goes down to them on this page, without any it opens the blog.
 */
export function QuickLinks({ hasBlog, bar = false, night = false, className = "" }: { hasBlog: boolean; bar?: boolean; night?: boolean; className?: string }) {
  // Two copies are on the page (the phone's grid and the desktop's bar, one hidden by CSS): each needs its own id.
  const titleId = useId();
  const look = bar ? text : night ? nightButton : button;
  // Icons only on the phone's buttons; the bar stays plain words.
  const icon = (svg: ReactNode) => (bar ? null : svg);
  return (
    <nav aria-labelledby={titleId} className={className}>
      <h2 id={titleId} className="sr-only">
        <Trans>クイックアクセス</Trans>
      </h2>
      <ul className={bar ? "flex flex-wrap items-center justify-end gap-x-2" : "grid grid-cols-2 gap-2 px-4 py-3"}>
        <li className="flex">
          <a href="#story-title" className={look}>
            {icon(<MountainIcon />)}
            <Trans context="quick-access">概要</Trans>
          </a>
        </li>
        <li className="flex">
          <Link href="/guide" className={look}>
            {icon(<InfoIcon />)}
            <Trans>ガイド</Trans>
          </Link>
        </li>
        <li className="flex">
          {hasBlog ? (
            <a href="#blog" className={look}>
              {icon(<DocumentIcon />)}
              <Trans>ブログ</Trans>
            </a>
          ) : (
            <Link href="/blog" className={look}>
              {icon(<DocumentIcon />)}
              <Trans>ブログ</Trans>
            </Link>
          )}
        </li>
        <li className="flex">
          <Link href="/sitemap" className={look}>
            {icon(<ListIcon />)}
            <Trans>すべてのページ</Trans>
          </Link>
        </li>
        {bar ? (
          <li className="flex">
            <a href={JAPAN_HERITAGE_URL} target="_blank" rel="noopener noreferrer" className={look}>
              <Trans>日本遺産</Trans>
              <span className="sr-only">
                <Trans>（外部サイトを新しいタブで開きます）</Trans>
              </span>
            </a>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
