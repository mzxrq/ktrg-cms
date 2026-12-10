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
 * stands to the right of the words on a desk only, so the wide screen is not half empty; phones and tablets never see it.
 */
export function Chapter({ ground, heading, id, children, wide, decoration, horizontal, roomy, aside, className = "" }: { ground: Ground; heading: ReactNode; id: string; children: ReactNode; wide?: ReactNode; decoration?: ReactNode; aside?: ReactNode; horizontal?: boolean; roomy?: boolean; /** Extra classes for the section (the story gives room above a longer seam fade). */ className?: string }) {
  const words = (
    <div data-reveal className={`min-w-0 ${roomy ? "desk:max-w-5xl" : "max-w-[40em]"} space-y-6 tall:@[42rem]:flex tall:@[42rem]:flex-1 tall:@[42rem]:flex-col tall:@[42rem]:gap-6 tall:@[42rem]:space-y-0`}>
      {children}
    </div>
  );
  return (
    <section data-ground aria-labelledby={id} className={`${ground} @container ${decoration ? "relative isolate overflow-hidden" : ""} flex flex-col gap-10 py-20 @[42rem]:py-28 ${className}`}>
      {decoration}
      <div className={`mx-auto flow-root w-full max-w-5xl px-5 @[42rem]:px-10 tall:@[42rem]:flex tall:@[42rem]:flex-row-reverse tall:@[42rem]:items-start tall:@[42rem]:gap-16 ${horizontal ? "desk:@[42rem]:flex-col! desk:@[42rem]:items-stretch! desk:@[42rem]:gap-8!" : ""}`}>
        <h2
          id={id}
          className={`mb-8 font-serif text-3xl font-bold leading-snug tracking-normal text-inherit tall:float-right tall:mb-4 tall:ml-5 tall:max-h-[22rem] tall:[writing-mode:vertical-rl] @[42rem]:text-4xl tall:@[42rem]:float-none tall:@[42rem]:m-0 ${horizontal ? "desk:float-none! desk:m-0! desk:max-h-none! desk:[writing-mode:horizontal-tb]! desk:text-5xl!" : ""}`}
        >
          {heading}
        </h2>
        {/* Plain block flow on a phone (a flex box would not wrap round the floating headline, only shrink beside it). */}
        {aside ? (
          <div className="min-w-0 tall:@[42rem]:flex-1 desk:flex desk:items-center desk:gap-12">
            {words}
            <div data-reveal className="hidden w-[36%] shrink-0 desk:block">
              {aside}
            </div>
          </div>
        ) : (
          words
        )}
      </div>
      {wide}
    </section>
  );
}
