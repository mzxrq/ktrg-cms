"use client";

import { useState, type ReactNode } from "react";
import { Trans } from "@lingui/react/macro";
import { buttonStyle } from "@/components/button";
import type { Ground } from "@/components/landing/Chapter";

/**
 * The home page's courses or its map, with one button to the other. The heading runs across, in little room: the first course's
 * photo should be in sight soon. The heading follows the view. Both views come ready-made from the server; only the chosen
 * one is drawn. `labels` are the home page's own words for the two headings (an editor's wording shows here too).
 */
export function CourseMapSection({ ground, labels, line, map, decoration }: { ground: Ground; labels: { courses: string; map: string }; line: ReactNode; map: ReactNode; decoration?: ReactNode }) {
  const [view, setView] = useState<"courses" | "map">("courses");
  const other = view === "courses" ? labels.map : labels.courses;
  return (
    <section data-ground aria-labelledby="routes-title" className={`${ground} @container relative isolate flex flex-col gap-5 overflow-hidden pb-12 pt-8 @[42rem]:py-20`}>
      {decoration}
      <h2 id="routes-title" className="mx-auto w-full max-w-5xl scroll-mt-20 px-5 text-3xl font-bold leading-snug text-inherit @[42rem]:px-10 @[42rem]:text-4xl">
        {view === "courses" ? labels.courses : labels.map}
      </h2>
      {view === "courses" ? line : map}
      <div className="mx-auto w-full max-w-5xl px-5 @[42rem]:px-10">
        <button type="button" onClick={() => setView(view === "courses" ? "map" : "courses")} className={buttonStyle("secondary", "md", "inline-flex")}>
          <Trans>{other}を見る</Trans>
        </button>
      </div>
    </section>
  );
}
