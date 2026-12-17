import type { Metadata } from "next";
import { Trans } from "@lingui/react/macro";
import { BackLink } from "@/components/BackLink";
import { Chapter, type Ground } from "@/components/landing/Chapter";
import { KuzuVine, SeamFade, StaffAndWaves, SutraScroll } from "@/components/landing/Decor";
import { ScrollProgress } from "@/components/landing/ScrollProgress";
import { StoryMotion } from "@/components/landing/StoryMotion";
import { initLingui } from "@/i18n/server";
import { TRAIL_KM } from "@/lib/rally";
import { parseRuby } from "@/lib/ruby";
import { pickPair } from "@/lib/pick-text";
import { STORY_SECTIONS, STORY_SOURCE_URL, storyParagraph } from "@/lib/story-text";

const TITLE = { ja: "葛城修験の物語", en: "The Story of Katsuragi Shugen", th: "เรื่องราวของคัตสึรางิชูเก็น" };

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: pickPair(TITLE, i18n.locale) };
}

// Our own telling of the story (lib/story-text.ts), set as chapters like the landing (reading register, docs/design-language.md):
// each on its own ground with one of our line drawings behind it, rising in as it arrives (StoryMotion; still with reduced motion).
const LOOK: { ground: Ground; Drawing: () => React.JSX.Element }[] = [
  { ground: "story-ground-paper", Drawing: SutraScroll }, // the sutra buried at the mounds
  { ground: "story-ground-sea", Drawing: StaffAndWaves }, // the walk starts at the sea: deep sea blue, not night
  { ground: "story-ground-surface", Drawing: KuzuVine }, // the villages, the kuzu vine of 葛城
  { ground: "story-ground-paper", Drawing: SutraScroll },
];

export default async function StoryPage() {
  const i18n = await initLingui();
  const locale = i18n.locale;
  return (
    <StoryMotion className="@container">
      <ScrollProgress />
      <div className="@[42rem]:mx-[calc((100%-100vw+var(--rail))/2)]">
        {/* data-landing-top: the layout drops its desktop top padding, so the coloured header starts at the top edge (2026-12-04). */}
        <header data-ground data-landing-top="" className="story-ground-surface @container relative isolate flex flex-col gap-8 overflow-hidden -mt-3 px-5 pb-16 pt-9 md:mt-0 md:pt-6 @[42rem]:px-10 @[42rem]:pb-24">
          {/* -mt-3: on a phone the bar leaves a 12 px strip of page colour under it; the ground now starts right at the bar. */}
          <KuzuVine />
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-10">
            <BackLink href="/">
              <Trans>ホーム</Trans>
            </BackLink>
            <h1 className="max-w-[16em] font-serif text-4xl font-bold leading-snug @2xl:text-6xl">{pickPair(TITLE, locale)}</h1>
            <p className="max-w-[32em] text-lg text-muted">{locale !== "ja" ? "Tracing the history and living culture of Katsuragi Shugen, from its origins to today." : "海から山へ続く、葛城修験の物語。"}</p>
          </div>
        </header>

        {STORY_SECTIONS.map((section, i) => {
          const { ground, Drawing } = LOOK[i % LOOK.length]!;
          const from = i === 0 ? "story-ground-surface" : LOOK[(i - 1) % LOOK.length]!.ground; // the opening is on surface
          return (
            <Chapter
              key={section.heading.ja}
              ground={ground}
              heading={pickPair(section.heading, locale)}
              id={`story-${i}`}
              // A longer, softer seam: the chapter starts lower so no word sits on the blend (--seam is the blend's height).
              // The sea chapter gets much more air: a tall quiet blue above its words, and a wide field of waves below that melts away.
              className={ground === "story-ground-sea" ? "pt-56 pb-64 [--seam:16rem] [--waves:70%] @2xl:pt-80 @2xl:pb-80 @2xl:[--seam:22rem]" : "pt-32 [--seam:9rem] @2xl:pt-44 @2xl:[--seam:12rem]"}
              decoration={
                <>
                  <SeamFade from={from} to={ground} />
                  {ground === "story-ground-sea" ? <StaffAndWaves fadeTo={LOOK[(i + 1) % LOOK.length]!.ground} /> : <Drawing />}
                </>
              }
            >
              {section.paragraphs.map((p) => (
                <p key={p.ja} className="text-lg leading-9">
                  {/* A reading is written after its word ("役行者{えんのぎょうじゃ}") and always shown over it, as the brackets were. */}
                  {(() => {
                    const text = storyParagraph(p, locale, TRAIL_KM);
                    return (parseRuby(text) ?? [{ text, reading: null }]).map((part, i) =>
                      part.reading ? (
                        <ruby key={i}>
                          {part.text}
                          <rp>(</rp>
                          <rt>{part.reading}</rt>
                          <rp>)</rp>
                        </ruby>
                      ) : (
                        part.text
                      ),
                    );
                  })()}
                </p>
              ))}
            </Chapter>
          );
        })}

        {/* The story ends on the team's mountains (as the landing's start chapter does), the source line standing above them. */}
        <p className="story-ground-paper relative isolate overflow-hidden px-5 pb-[clamp(9rem,34vw,22rem)] pt-10 text-base text-muted @2xl:px-10">
          <span aria-hidden="true" className="outro-mountains pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[clamp(7rem,30vw,20rem)]" />
          <span className="mx-auto block w-full max-w-5xl">
            {locale !== "ja" ? "Based on information from the Katsuragi Shugen Japan Heritage site." : "本ページの内容は、日本遺産・葛城修験の公式サイトを参考に作成しています。"}
            <a href={STORY_SOURCE_URL} target="_blank" rel="noopener noreferrer" className="tap-target inline-flex items-center font-bold underline underline-offset-4">
              {locale !== "ja" ? "Visit official site" : "公式サイトへ"}
            </a>
          </span>
        </p>
      </div>
    </StoryMotion>
  );
}
