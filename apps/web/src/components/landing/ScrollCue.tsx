"use client";

import { useEffect, useState } from "react";
import { Trans } from "@lingui/react/macro";
import { ChevronDownIcon } from "@/components/icons";
import { cueVisible } from "@/lib/landing-story";

/**
 * "There is more below": a small chip at the bottom right of the home page, gone once the visitor has scrolled. Back on
 * 2026-12-10 (the president: the home page did not look scrollable); it stands in the corner now, not on the short banner.
 * The arrow bobs only when motion is allowed (`.scroll-cue-arrow` in globals.css). Tapping it scrolls most of a screen down,
 * smoothly only when the visitor allows motion. Above the phone's tab bar.
 */
export function ScrollCue() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const onScroll = () => setVisible(cueVisible(window.scrollY));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const go = () => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.hasAttribute("data-calm");
    window.scrollBy({ top: window.innerHeight * 0.85, behavior: calm ? "auto" : "smooth" });
  };
  return (
    <div className={`pointer-events-none fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-30 md:bottom-6 md:right-6 transition-opacity duration-300 motion-reduce:transition-none ${visible ? "opacity-100" : "opacity-0"}`}>
      {/* Once it has faded out it can be neither tapped nor reached with the keyboard. */}
      <button
        type="button"
        onClick={go}
        tabIndex={visible ? undefined : -1}
        aria-hidden={visible ? undefined : true}
        className={`tap-target flex items-center gap-2 rounded-xl bg-ink px-4 text-base font-bold text-paper shadow-lg ${visible ? "pointer-events-auto" : ""}`}
      >
        <Trans>スクロール</Trans>
        <span aria-hidden="true" className="scroll-cue-arrow">
          <ChevronDownIcon />
        </span>
      </button>
    </div>
  );
}
