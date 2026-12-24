"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useLingui } from "@lingui/react/macro";
import { buttonStyle } from "@/components/button";

const noop = () => () => {};
const url = () => window.location.href;
const canShare = () => typeof navigator.share === "function";

/**
 * Share a page (a blog post, a course): the phone's own share sheet where there is one, a copy-the-link button, and LINE and X. The address is the
 * page's own, read in the browser; until then (and on the server) the buttons that need it wait.
 */
export function ShareButtons({ title, large = false }: { title: string; /** The width of its column: LINE and X side by side, the others full width. */ large?: boolean }) {
  const { t } = useLingui();
  const href = useSyncExternalStore(noop, url, () => "");
  const native = useSyncExternalStore(noop, canShare, () => false);
  // A count, not a flag: a second copy restarts the 2.5 s, and leaving the page clears the timer.
  const [copied, setCopied] = useState(0);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(0), 2500);
    return () => clearTimeout(id);
  }, [copied]);
  const [manual, setManual] = useState(false);
  const button = buttonStyle("secondary", large ? "lg" : "sm", "inline-flex");
  const whole = large ? `${button} col-span-2` : button;

  async function copy() {
    try {
      await navigator.clipboard.writeText(href);
      setCopied((n) => n + 1);
    } catch {
      setManual(true);
    }
  }

  return (
    <div className={large ? "grid grid-cols-2 gap-3" : "flex flex-wrap items-center gap-2"} role="group" aria-label={t`共有`}>
      {native ? (
        <button type="button" className={whole} onClick={() => void navigator.share({ title, url: href }).catch(() => {})}>
          {t`共有する`}
        </button>
      ) : null}
      <a className={button} aria-disabled={!href} target="_blank" rel="noopener noreferrer" href={href ? `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(href)}` : undefined}>
        LINE
      </a>
      <a className={button} aria-disabled={!href} target="_blank" rel="noopener noreferrer" href={href ? `https://twitter.com/intent/tweet?url=${encodeURIComponent(href)}&text=${encodeURIComponent(title)}` : undefined}>
        X
      </a>
      <button type="button" className={whole} disabled={!href} onClick={() => void copy()} aria-live="polite">
        {copied ? t`コピーしました` : t`リンクをコピー`}
      </button>
      {manual ? (
        <label className="col-span-2 w-full text-base">
          {t`このリンクをコピーしてください`}
          <input readOnly value={href} autoFocus onFocus={(e) => e.currentTarget.select()} className="tap-target mt-1 block w-full rounded border border-ink bg-paper px-3 text-ink" />
        </label>
      ) : null}
    </div>
  );
}
