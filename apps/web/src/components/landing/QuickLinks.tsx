import Link from "next/link";
import { useId } from "react";
import { Trans } from "@lingui/react/macro";
import { buttonStyle } from "@/components/button";
import { DocumentIcon, InfoIcon, ListIcon, MountainIcon } from "@/components/icons";

/** The Katsuragi Shugen story on the Agency for Cultural Affairs' Japan Heritage portal (checked 2026-12-04; only the Japanese page could be checked). */
export const JAPAN_HERITAGE_URL = "https://japan-heritage.bunka.go.jp/ja/stories/story099/";

// A brand-red icon before each word, so the set does not read as four blank boxes (2026-12-04, user: "more life").
const grid = "flex w-full justify-start gap-2.5 whitespace-nowrap px-4 [&_svg]:size-6 [&_svg]:shrink-0";
const button = buttonStyle("secondary", "sm", `${grid} border-line bg-surface [&_svg]:text-brand-strong`);
// On the dark ground (the journey's story chapter under the banner): light words, a faint light fill, the plain brand red for
// the icons (about 3.5:1 on night; brand is for icons, never for words).
const nightButton = `tap-target inline-flex items-center rounded-xl border border-on-night/40 bg-on-night/10 text-base font-bold text-on-night hover:bg-on-night/20 ${grid} [&_svg]:text-brand`;

/**
 * The home page's quick access (2026-12-04, user): four buttons under the banner, about, guides, blog and all pages, two by
 * two on a phone and in one row from a tablet up (the text bar above the banner on a desktop was dropped the same day). The
 * Japan Heritage portal is in the official links near the end of the page (Landing.tsx). `hasBlog`: with posts published
 * the blog link goes down to them on this page, without any it opens the blog.
 */
export function QuickLinks({ hasBlog, night = false, className = "" }: { hasBlog: boolean; night?: boolean; className?: string }) {
  const titleId = useId();
  const look = night ? nightButton : button;
  return (
    <nav aria-labelledby={titleId} className={className}>
      <h2 id={titleId} className="sr-only">
        <Trans>クイックアクセス</Trans>
      </h2>
      <ul className="mx-auto grid max-w-6xl grid-cols-2 gap-2 px-4 py-3 @[42rem]:grid-cols-4 @[42rem]:gap-3 @[42rem]:px-6">
        <li className="flex">
          <a href="#story-title" className={look}>
            <MountainIcon />
            <Trans context="quick-access">概要</Trans>
          </a>
        </li>
        <li className="flex">
          <Link href="/guide" className={look}>
            <InfoIcon />
            <Trans>ガイド</Trans>
          </Link>
        </li>
        <li className="flex">
          {hasBlog ? (
            <a href="#blog" className={look}>
              <DocumentIcon />
              <Trans>ブログ</Trans>
            </a>
          ) : (
            <Link href="/blog" className={look}>
              <DocumentIcon />
              <Trans>ブログ</Trans>
            </Link>
          )}
        </li>
        <li className="flex">
          <Link href="/sitemap" className={look}>
            <ListIcon />
            <Trans>すべてのページ</Trans>
          </Link>
        </li>
      </ul>
    </nav>
  );
}
