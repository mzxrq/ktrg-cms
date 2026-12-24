import type { ReactNode } from "react";

export type Ground = "story-ground-paper" | "story-ground-surface" | "story-ground-inverse" | "story-ground-sea";

/**
 * One chapter of a reading page (docs/design-language.md): its own ground, a headline set vertically for Japanese on a
 * tall screen (else across the top), and the words, which fade up together when StoryMotion is on (`data-reveal`).
 * On a phone the vertical headline floats at the right: the words run beside it and then use the full width under it,
 * so no column is kept for it. With room (@42rem), headline and words stand side by side as two columns. `wide` is for
 * what needs the full width (a map, a list of courses), under the words. `decoration` is drawn behind the words
 * (a stacking context of the chapter's own, so it never covers text). On a desk (docs/landing-desktop-design.md) `horizontal`
 * sets the headline across the page above the words, and `roomy` lets the words column (a film) use the width. `aside` (a photo)
 * fills one side of the chapter edge to edge on a wide desk (from 1280 px), fading into the ground toward the words, so the
 * screen is not half empty; the words keep the rest and never stand on it. Phones and tablets never see it.
 */
export function Chapter({ ground, heading, id, children, wide, decoration, horizontal, roomy, aside, asideSide = "right", across = false, className = "" }: { /** The headline runs across the top on a phone too, in less room: for a section that is read as a list. */ across?: boolean; ground: Ground; heading: ReactNode; id: string; children: ReactNode; wide?: ReactNode; decoration?: ReactNode; aside?: ReactNode; /** Which side the photo fills; the chapters alternate. */ asideSide?: "left" | "right"; horizontal?: boolean; roomy?: boolean; /** Extra classes for the section (the story gives room above a longer seam fade). */ className?: string }) {
  const words = (
    <div data-reveal className={`min-w-0 ${across ? "space-y-6" : "space-y-6 tall:@[42rem]:flex tall:@[42rem]:flex-1 tall:@[42rem]:flex-col tall:@[42rem]:gap-6 tall:@[42rem]:space-y-0"} ${roomy ? "desk:max-w-5xl" : "max-w-[40em]"}`}>
      {children}
    </div>
  );
  const left = asideSide === "left";
  return (
    <section data-ground aria-labelledby={id} className={`${ground} @container ${decoration || aside ? "relative isolate overflow-hidden" : ""} ${aside ? (left ? "desk:xl:pl-[42%] desk:xl:pr-20" : "desk:xl:pr-[42%] desk:xl:pl-20") : ""} flex flex-col gap-10 ${across ? "py-12 @[42rem]:py-20" : "py-20 @[42rem]:py-28"} ${className}`}>
      {decoration}
      {aside ? (
        // Faded with a mask, not a colour laid over it, so the ground's own pattern shows through (the course pill's fade, RoutePill).
        <div data-reveal className={`absolute inset-y-0 hidden w-[42%] desk:xl:block ${left ? "left-0 [mask-image:linear-gradient(to_left,transparent,#000_45%)]" : "right-0 [mask-image:linear-gradient(to_right,transparent,#000_45%)]"}`}>
          {aside}
        </div>
      ) : null}
      <div className={`mx-auto flow-root w-full max-w-5xl px-5 @[42rem]:px-10 ${across ? "" : "tall:@[42rem]:flex tall:@[42rem]:flex-row-reverse tall:@[42rem]:items-start tall:@[42rem]:gap-16"} ${horizontal ? "desk:@[42rem]:flex-col! desk:@[42rem]:items-stretch! desk:@[42rem]:gap-8!" : ""}`}>
        <h2
          id={id}
          className={`mb-8 font-serif text-3xl font-bold leading-snug tracking-normal text-inherit @[42rem]:text-4xl ${across ? "" : "tall:float-right tall:mb-4 tall:ml-5 tall:max-h-[22rem] tall:[writing-mode:vertical-rl] tall:@[42rem]:float-none tall:@[42rem]:m-0"} ${horizontal && !across ? "desk:float-none! desk:m-0! desk:max-h-none! desk:[writing-mode:horizontal-tb]! desk:text-5xl!" : ""}`}
        >
          {heading}
        </h2>
        {/* Plain block flow on a phone (a flex box would not wrap round the floating headline, only shrink beside it). */}
        {words}
      </div>
      {wide}
    </section>
  );
}
