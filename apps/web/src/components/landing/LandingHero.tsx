import { Trans } from "@lingui/react/macro";
import { HeroSlides, type HeroSlide } from "@/components/landing/HeroSlides";
import type { BannerSlide } from "@/lib/banners";
import { ChevronIcon } from "@/components/icons";
import { KatsuragiLogo } from "@/components/KatsuragiLogo";
import { LocaleSelect } from "@/components/LocaleSwitcher";

// The first screen of the home page: the admin's banner photos from edge to edge with the line over them. With no banner yet, one
// photo of the trail (public/home, from the Japan Heritage council, reused with their permission: decisions log 2026-11-02) stands in.

const FALLBACK: HeroSlide = { src: "/home/top_slider_img01.jpg", alt: "", unoptimized: false };

/** The large opening photo and the one button on it, on a first visit and for a returning visitor (HomeProgress.tsx). */
export const HERO_HEIGHT = "h-[min(86svh,48rem)] min-h-96";
export const heroButton = "tap-target inline-flex w-fit items-center justify-center gap-2 rounded-xl bg-on-night px-6 py-3 text-xl font-bold text-night hover:bg-on-night/85";

/** Japanese set down the right side of that photo, apart from the button so it has the whole height. Its size follows the screen's height: nine characters always fit in one line. */
export const DOWN_THE_PHOTO = "tall:absolute tall:right-6 tall:top-20 tall:text-[min(2.25rem,6.8svh)]! tall:tracking-[0.05em] tall:[writing-mode:vertical-rl] tall:@[42rem]:right-14 tall:@[42rem]:text-[min(3rem,6.8svh)]!";

/** The logo in white: its colours are theme tokens, so they are set to white for this one. Not where the sidebar already shows it (2026-12-04, user). */
const logo = (size: string) => <KatsuragiLogo className={`${size} w-auto shrink-0 wide:hidden [--color-brand:#fff] [--color-ink:#fff] [filter:drop-shadow(0_1px_4px_rgb(0_0_0/0.6))]`} />;

/** The language at the top left of the photo (the photo's progress dots are top right), as one drop-down rather than two buttons so it keeps clear of the
 * line (2026-11-17). On a tablet it lines up with the メニュー button (same top and height).
 * On a desktop too, although the sidebar has one: someone who cannot read the page looks at the top of it (2026-12-24, user). */
export const HeroLanguage = () => (
  <div className="absolute left-3 top-[calc(0.75rem+var(--top-clear))] z-10 md:top-[calc(0.25rem+var(--top-clear))] md:[&_select]:min-h-11">
    <LocaleSelect />
  </div>
);

/** What both openings share: the line, large and in the reading face. */
const Line = ({ line, className = "" }: { line: string; className?: string }) => (
  <h1 id="hero-title" className={`whitespace-pre-line font-serif text-3xl font-bold leading-snug text-white [text-shadow:0_1px_8px_rgb(0_0_0/0.7)] ${className}`}>
    <span className="sr-only">
      <Trans>葛城修験</Trans>{" "}
    </span>
    {line}
  </h1>
);

/**
 * `bare`: the short banner (a third of a phone screen) that opens the pinned scene and a returning visitor's page when no place is next.
 * Otherwise a first visit's opening (2026-12-23, user: the page was too plain to draw anyone in): the photo nearly fills the
 * screen and is left bright, the line runs down it, and the only button goes straight to the courses.
 */
export function LandingHero({ slides, locale, line, bare = false }: { slides: BannerSlide[]; locale: string; line: string; bare?: boolean }) {
  const own: HeroSlide[] = slides.flatMap((s) => (s.src ? [{ src: s.src, alt: locale === "ja" ? s.altJa : s.altEn, credit: s.credit, unoptimized: true }] : []));
  const photos = own.length > 0 ? own : [FALLBACK];
  return (
    // data-cover: like a course page's photo, the picture runs behind the status bar of the installed app (globals.css).
    // data-hero-logo: the phone's top bar hides its own small logo over this one (globals.css).
    <section data-cover data-hero-logo="" aria-labelledby="hero-title" className={`relative overflow-hidden bg-surface ${bare ? "h-80 @[42rem]:h-[27rem]" : HERO_HEIGHT}`}>
      <HeroSlides slides={photos}>
        {bare ? (
          <>
            <div className="absolute inset-0 bg-black/40" />
            {/* The logo first and bigger (2026-11-18: too small under the line): the column starts below the language menu and the photo dots. */}
            <div className="absolute inset-0 mx-auto flex max-w-6xl flex-col items-center justify-center gap-5 px-12 pb-4 pt-16 text-center @[42rem]:pt-6">
              {logo("h-14 @[42rem]:h-24")}
              <Line line={line} className="@[34rem]:text-4xl @[42rem]:text-5xl" />
            </div>
          </>
        ) : (
          <>
            {/* Dark only where words stand. */}
            <div className="absolute inset-0 bg-linear-to-t from-black/75 via-black/10 to-black/40" />
            <div className="absolute inset-0 mx-auto flex max-w-6xl flex-col gap-5 px-6 pb-14 pt-20 @[42rem]:px-12 @[42rem]:pb-16">
              {logo("h-16 self-start @[42rem]:h-24")}
              <Line line={line} className={`text-4xl! @[42rem]:text-5xl! ${DOWN_THE_PHOTO}`} />
              <a href="#routes-title" className={`pointer-events-auto mt-auto ${heroButton}`}>
                <Trans>歩けるコースを見る</Trans>
                <ChevronIcon />
              </a>
            </div>
          </>
        )}
      </HeroSlides>
      <HeroLanguage />
    </section>
  );
}
