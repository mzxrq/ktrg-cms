"use client";

import { useState, type ReactNode } from "react";
import type { Ground } from "@/components/landing/Chapter";

/**
 * The home page's courses and map with a two-button switch. The heading runs across, in little room: the first course's
 * photo should be in sight soon. The heading follows the view. Both views come ready-made from the server; only the chosen
 * one is drawn. `labels` are the home page's own words for the two headings (an editor's wording shows here too).
 */
export function CourseMapSection({ ground, labels, line, map, decoration }: { ground: Ground; labels: { courses: string; map: string }; line: ReactNode; map: ReactNode; decoration?: ReactNode }) {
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
    <section data-ground aria-labelledby="routes-title" className={`${ground} @container relative isolate flex flex-col gap-5 overflow-hidden pb-12 pt-8 @[42rem]:py-20`}>
      {decoration}
      <h2 id="routes-title" className="mx-auto w-full max-w-5xl scroll-mt-20 px-5 text-3xl font-bold leading-snug text-inherit @[42rem]:px-10 @[42rem]:text-4xl">
        {view === "courses" ? labels.courses : labels.map}
      </h2>
      {view === "courses" ? line : map}
      <div role="group" aria-label={`${labels.courses} / ${labels.map}`} className="mx-auto flex w-full max-w-5xl gap-2 px-5 @[42rem]:px-10">
        {button("courses", labels.courses)}
        {button("map", labels.map)}
      </div>
    </section>
  );
}
