"use client";

import { useState, type ReactNode } from "react";
import { Chapter, type Ground } from "@/components/landing/Chapter";

/**
 * The home page's courses and map as one chapter with a two-button switch (コース案内 / 全体マップ). The heading follows the
 * view. Both views come ready-made from the server; only the chosen one is drawn. Nothing animates, so reduced motion needs
 * no special case. `labels` are the home page's own words for the two headings (an editor's wording shows here too).
 */
export function CourseMapSection({ ground, labels, line, map, decoration, horizontal }: { ground: Ground; labels: { courses: string; map: string }; line: ReactNode; map: ReactNode; decoration?: ReactNode; horizontal?: boolean }) {
  const [view, setView] = useState<"courses" | "map">("courses");
  const button = (v: "courses" | "map", label: string) => (
    <button
      type="button"
      aria-pressed={view === v}
      onClick={() => setView(v)}
      className={`tap-target flex-1 rounded-xl border px-3 text-lg font-bold ${view === v ? "border-brand-strong bg-brand-strong text-on-brand-strong" : "border-line bg-surface text-ink"}`}
    >
      {label}
    </button>
  );
  return (
    <Chapter
      ground={ground}
      heading={view === "courses" ? labels.courses : labels.map}
      id="routes-title"
      horizontal={horizontal}
      decoration={decoration}
      wide={
        <>
          <div role="group" aria-label={`${labels.courses} / ${labels.map}`} className="mx-auto flex w-full max-w-5xl gap-2 px-5 @[42rem]:px-10">
            {button("courses", labels.courses)}
            {button("map", labels.map)}
          </div>
          {view === "courses" ? line : map}
        </>
      }
    >
      {null}
    </Chapter>
  );
}
