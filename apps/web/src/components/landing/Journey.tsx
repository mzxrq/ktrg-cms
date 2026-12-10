import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Trans } from "@lingui/react/macro";
import { buttonStyle } from "@/components/button";
import { Chapter } from "@/components/landing/Chapter";
import { EnNoGyoja, SutraScroll, StaffAndWaves } from "@/components/landing/Decor";
import { DeskPanel } from "@/components/landing/DeskPanel";
import { JourneyFlow } from "@/components/landing/JourneyFlow";
import { JourneyScene } from "@/components/landing/JourneyScene";
import { LandingHero } from "@/components/landing/LandingHero";
import { CreditBadge } from "@/components/PhotoCredit";
import type { BannerSlide } from "@/lib/banners";
import type { RouteSummary } from "@/lib/content";
import type { HomeSlot } from "@/lib/home-text";
import { moundSealPoints, stageLine } from "@/lib/journey";
import { panelPhotos, type PanelPhoto } from "@/lib/landing-desktop";
import { focusStyle } from "@/lib/photo-focus";
import { MOUND_PLACES, TOTAL_MOUNDS, TOTAL_ROUTES, TOTAL_STAMPS, TRAIL_KM } from "@/lib/rally";
import { RIDGE_HEIGHT, RIDGE_WIDTH, ridgePath } from "@/lib/ridge";

/**
 * The landing for a first-time visitor, as three beats (docs/landing-journey-design.md, docs/landing-story-design.md): the sea
 * (the hero), the ridge (what Katsuragi Shugen is, the real line of the whole trail) and the seals (the stamp rally). The map,
 * the video, the courses and the start (さあ、はじめましょう) follow as chapters (Landing.tsx).
 *
 * This is the complete page as plain stacked sections: the ridge is drawn, the seals are placed, every word and button is
 * there. It is what a visitor gets with no script, with calm on, or with reduced motion. JourneyScene (motion allowed) only
 * adds to it, through the data-* markers: data-journey (the whole), data-beat 0..2, data-ridge (the line), data-seal.
 * The words are the editable home words, so an editor's text shows here too.
 */
export function Journey({ slides, routes, locale, w, chapterPhotos = [], flow = false, still = false }: { slides: BannerSlide[]; routes: RouteSummary[]; locale: string; w: Record<HomeSlot, string>; chapterPhotos?: (string | null)[]; /** The page scrolls on, nothing is pinned (JourneyFlow); off = the older pinned scene (詳細設定). */ flow?: boolean; /** No scene at all: the stacked page (the admin's preview). */ still?: boolean }) {
  const ridge = ridgePath(routes);
  const line = stageLine(ridge);
  // One seal for every stamp place, grouped by mound: a mound with two places (3, 14, 28) gets a pair.
  const seals = moundSealPoints(line.points, MOUND_PLACES);
  const Scene = still ? StillScene : flow ? JourneyFlow : JourneyScene;
  // The course photos, then the first banner photo, then the trail photo of the Japan Heritage council (an editor's own first).
  // The pinned scene shows them in its picture panel; the scrolling page beside the words of each beat.
  const photos = panelPhotos(routes, slides.find((s) => s.src)?.src ?? null, "/home/top_slider_img01.jpg", 2, chapterPhotos);
  const aside = (i: number) => (flow ? <BesidePhoto photo={photos[i]!} /> : undefined);

  return (
    <Scene seals={TOTAL_STAMPS}>
      {/* For anyone who does not want the introduction: a real link, first in the tab order. */}
      <a href="#start-title" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-40 focus:rounded-full focus:bg-paper focus:px-4 focus:py-2 focus:text-lg focus:font-bold focus:text-ink focus:underline">
        <Trans>紹介をスキップ</Trans>
      </a>
      <div data-journey-stage>
        <div data-beat="0">
          <LandingHero slides={slides} locale={locale} line={w.heroLine} bare />
        </div>

        <div data-beat="1">
          <Chapter horizontal={flow} ground="story-ground-inverse" heading={w.storyHeading} id="story-title" decoration={<StaffAndWaves />} aside={aside(0)}>
            <p className="text-lg leading-9">{w.storyText}</p>
            <Link href="/story" className="tap-target inline-flex items-center text-lg font-bold underline underline-offset-4">
              <Trans>ストーリーを読む</Trans>
            </Link>
            {/* The drawing stands beside the facts, not under them: a taller beat would not fit the screen and the scene would
                fall back to the stacked page (JourneyScene's beatsFit). */}
            <div className="flex items-end gap-4">
              {/* One ruled row per fact on a phone (English values are longer), three columns from a wider box. */}
              <dl className="grid min-w-0 flex-1 grid-cols-1 gap-3 @[34rem]:grid-cols-3 @[34rem]:text-center">
                <Fact term={<Trans>コース</Trans>} value={<Trans>全{TOTAL_ROUTES}コース</Trans>} />
                <Fact term={<Trans>総距離</Trans>} value={<Trans>約{TRAIL_KM}km</Trans>} />
                <Fact term={<Trans>経塚</Trans>} value={<Trans>{TOTAL_MOUNDS}か所</Trans>} />
              </dl>
              <figure className="flex w-28 shrink-0 flex-col gap-1 @[34rem]:w-36">
                <EnNoGyoja className="h-auto w-full" />
                <figcaption className="text-base opacity-90">{keepBracketWhole(w.storyCaption)}</figcaption>
              </figure>
            </div>
          </Chapter>
        </div>

        {/* The line of the whole trail and a seal for every sutra mound. The real profile when we hold one, else a plain straight
            line (never an invented one); the seals stand evenly along it, for the rally, not as places on a map. */}
        <figure data-ridge-stage className="story-ground-inverse flex flex-col gap-3 px-5 pb-16 @[42rem]:px-10">
          <div className="relative mx-auto h-32 w-full max-w-5xl @[42rem]:h-44" aria-hidden="true">
            <svg viewBox={`0 0 ${RIDGE_WIDTH} ${RIDGE_HEIGHT}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
              <path data-ridge d={line.d} pathLength={1} fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </svg>
            {/* HTML dots on the line, so they stay round while the picture is stretched to the width. */}
            {seals.map(([x, y], i) => (
              <span
                key={i}
                data-seal
                // The ring is the figure's own text colour (pale on the night stage, ink on paper): the shu fill alone is under 3:1 on night.
                className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-shu ring-1 ring-current @[42rem]:size-3 @[42rem]:ring-2"
                style={{ left: `${(x / RIDGE_WIDTH) * 100}%`, top: `${(y / RIDGE_HEIGHT) * 100}%` }}
              />
            ))}
          </div>
          {ridge ? (
            <figcaption className="mx-auto w-full max-w-5xl text-base opacity-90">
              <Trans>
              海から山へ。{ridge.courses}コースの標高をつないだ高低図です（最高地点：約{ridge.topM}m）。
              </Trans>
            </figcaption>
          ) : null}
        </figure>

        <div data-beat="2">
          <Chapter horizontal={flow} ground="story-ground-surface" heading={w.rallyHeading} id="rally-title" decoration={<SutraScroll />} aside={aside(1)}>
            <p className="font-serif text-2xl font-bold leading-snug">{w.rallyLead}</p>
            <p className="text-lg leading-9">{w.rallyText}</p>
            <Link href="/rallies" className={buttonStyle("secondary", "lg", "flex w-full @[34rem]:w-fit")}>
              <Trans>スタンプラリーを見る</Trans>
            </Link>
          </Chapter>
        </div>

        {/* A desktop's picture panel and step marker (drawn only there, only while the pinned scene is live; see DeskPanel). */}
        {flow ? null : <DeskPanel photos={photos} />}
      </div>
    </Scene>
  );
}

/** A beat's photo beside its words on a desk (Chapter's aside): nearly square corners, the credit on the photo. */
function BesidePhoto({ photo }: { photo: PanelPhoto }) {
  return (
    <figure className="relative aspect-[4/5] max-h-[70svh] w-full overflow-hidden rounded-sm">
      <Image src={photo.src} alt="" fill sizes="35vw" className="object-cover" style={focusStyle(photo.focus)} unoptimized={photo.src.startsWith("http")} />
      <CreditBadge credit={photo.credit} />
    </figure>
  );
}

/** A name with a second name in brackets breaks only before the bracket: 「(En no Gyoja)」 stays on one line (2026-12-04, user). */
function keepBracketWhole(text: string) {
  const at = text.search(/[(（]/);
  if (at <= 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <span className="whitespace-nowrap">{text.slice(at)}</span>
    </>
  );
}

function Fact({ term, value }: { term: ReactNode; value: ReactNode }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] items-baseline gap-x-3 border-t border-current pt-3 @[34rem]:flex @[34rem]:flex-col @[34rem]:gap-1">
      <dt className="text-base opacity-90">{term}</dt>
      <dd className="whitespace-nowrap text-lg font-bold @[34rem]:text-xl">{value}</dd>
    </div>
  );
}

/** The journey with no motion: what a visitor with calm on gets, the stacked page. */
function StillScene({ children }: { children: ReactNode; seals: number }) {
  return <div data-journey>{children}</div>;
}
