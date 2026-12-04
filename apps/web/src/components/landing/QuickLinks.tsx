import Link from "next/link";
import { useId } from "react";
import { Trans } from "@lingui/react/macro";
import { buttonStyle } from "@/components/button";

/** The Katsuragi Shugen story on the Agency for Cultural Affairs' Japan Heritage portal (checked 2026-12-04; only the Japanese page could be checked). */
export const JAPAN_HERITAGE_URL = "https://japan-heritage.bunka.go.jp/ja/stories/story099/";

const chip = buttonStyle("secondary", "sm", "inline-flex shrink-0 snap-start whitespace-nowrap");

/**
 * The home page's quick access (2026-12-04, user): about, blog, guides, all pages and the Japan Heritage portal. One row that
 * slides sideways under the banner on a phone; on a desktop the same links sit in the bar above it. `hasBlog`: with posts
 * published the blog link goes down to them on this page, without any it opens the blog.
 */
export function QuickLinks({ hasBlog, className = "" }: { hasBlog: boolean; className?: string }) {
  // Two copies are on the page (the phone's row and the desktop's bar, one hidden by CSS): each needs its own id.
  const titleId = useId();
  return (
    <nav aria-labelledby={titleId} className={className}>
      <h2 id={titleId} className="sr-only">
        <Trans>クイックアクセス</Trans>
      </h2>
      <ul className="flex snap-x gap-2 overflow-x-auto overscroll-x-contain px-4 py-3 [scrollbar-width:none] @[42rem]:overflow-visible @[42rem]:p-0 [&::-webkit-scrollbar]:hidden">
        <li className="flex">
          <a href="#story-title" className={chip}>
            <Trans context="quick-access">概要</Trans>
          </a>
        </li>
        <li className="flex">
          {hasBlog ? (
            <a href="#blog" className={chip}>
              <Trans>ブログ</Trans>
            </a>
          ) : (
            <Link href="/blog" className={chip}>
              <Trans>ブログ</Trans>
            </Link>
          )}
        </li>
        <li className="flex">
          <Link href="/guide" className={chip}>
            <Trans>ガイド</Trans>
          </Link>
        </li>
        <li className="flex">
          <Link href="/sitemap" className={chip}>
            <Trans>すべてのページ</Trans>
          </Link>
        </li>
        <li className="flex">
          <a href={JAPAN_HERITAGE_URL} target="_blank" rel="noopener noreferrer" className={chip}>
            <Trans>日本遺産</Trans>
            <span className="sr-only">
              <Trans>（外部サイトを新しいタブで開きます）</Trans>
            </span>
          </a>
        </li>
      </ul>
    </nav>
  );
}
