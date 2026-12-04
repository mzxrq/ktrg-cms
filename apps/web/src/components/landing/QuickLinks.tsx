import Link from "next/link";
import { useId } from "react";
import { Trans } from "@lingui/react/macro";
import { buttonStyle } from "@/components/button";

/** The Katsuragi Shugen story on the Agency for Cultural Affairs' Japan Heritage portal (checked 2026-12-04; only the Japanese page could be checked). */
export const JAPAN_HERITAGE_URL = "https://japan-heritage.bunka.go.jp/ja/stories/story099/";

// A tablet or desktop: plain words in the bar above the banner, underlined in brand red on hover (2026-12-04, user: buttons
// there looked heavy). A phone: a 2 x 2 grid of buttons under the banner.
const text =
  "tap-target inline-flex items-center px-2 text-lg font-bold underline decoration-transparent decoration-2 underline-offset-8 transition-colors hover:decoration-brand-strong focus-visible:decoration-brand-strong";
const button = buttonStyle("secondary", "sm", "flex w-full whitespace-nowrap");

/**
 * The home page's quick access (2026-12-04, user): about, guides, blog and all pages; the bar also links the Japan Heritage
 * portal (on a phone that link is in the official links near the end of the page, Landing.tsx). `hasBlog`: with posts
 * published the blog link goes down to them on this page, without any it opens the blog.
 */
export function QuickLinks({ hasBlog, bar = false, className = "" }: { hasBlog: boolean; bar?: boolean; className?: string }) {
  // Two copies are on the page (the phone's grid and the desktop's bar, one hidden by CSS): each needs its own id.
  const titleId = useId();
  const look = bar ? text : button;
  return (
    <nav aria-labelledby={titleId} className={className}>
      <h2 id={titleId} className="sr-only">
        <Trans>クイックアクセス</Trans>
      </h2>
      <ul className={bar ? "flex flex-wrap items-center justify-end gap-x-2" : "grid grid-cols-2 gap-2 px-4 py-3"}>
        <li className="flex">
          <a href="#story-title" className={look}>
            <Trans context="quick-access">概要</Trans>
          </a>
        </li>
        <li className="flex">
          <Link href="/guide" className={look}>
            <Trans>ガイド</Trans>
          </Link>
        </li>
        <li className="flex">
          {hasBlog ? (
            <a href="#blog" className={look}>
              <Trans>ブログ</Trans>
            </a>
          ) : (
            <Link href="/blog" className={look}>
              <Trans>ブログ</Trans>
            </Link>
          )}
        </li>
        <li className="flex">
          <Link href="/sitemap" className={look}>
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
