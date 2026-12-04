import Link from "next/link";
import type { ReactNode } from "react";
import { Trans } from "@lingui/react/macro";
import { HeroSlides, type HeroSlide } from "@/components/landing/HeroSlides";
import type { BannerSlide } from "@/lib/banners";
import { buttonStyle } from "@/components/button";
import { KatsuragiLogo } from "@/components/KatsuragiLogo";
import { LocaleSelect } from "@/components/LocaleSwitcher";
import { QuickLinks } from "@/components/landing/QuickLinks";

// The first screen of the landing page: the admin's banner photos run from edge to edge of the page, with the line over them,
// and under them the buttons. With no banner yet, one photo of the trail (public/home, from the Japan Heritage council, reused
// with their permission: decisions log 2026-11-02) stands in. The words sit on a dark fade so they read on any photo; the
// buttons are below the photos, on the page colour, so their contrast does not depend on a picture.

const primary = buttonStyle("primary", "lg", "inline-flex");
const secondary = buttonStyle("secondary", "lg", "inline-flex");

const FALLBACK: HeroSlide = { src: "/home/top_slider_img01.jpg", alt: "", unoptimized: false };

/**
 * `title` (a signed-in visitor's greeting) takes the line's place, with the line kept small above it; `children` take the
 * buttons' place on the patterned band below (their progress, instead of signing up). `bare` leaves the band out: the
 * home page's banner (signed in, and the first beat of the journey, Journey.tsx), with the quick access links instead.
 * Since 2026-12-04 (user) that banner is short: a third of a phone screen; on a desktop a bar above it holds the language
 * and the links. `hasBlog` decides where the blog link goes (QuickLinks).
 */
/** The logo in white: its colours are theme tokens, so they are set to white for this one. Not where the sidebar already shows it (2026-12-04, user). */
const logo = (size: string) => <KatsuragiLogo className={`${size} w-auto shrink-0 wide:hidden [--color-brand:#fff] [--color-ink:#fff] [filter:drop-shadow(0_1px_4px_rgb(0_0_0/0.6))]`} />;

export function LandingHero({ slides, locale, line, title, children, bare = false, hasBlog = false }: { slides: BannerSlide[]; locale: string; line: string; title?: ReactNode; children?: ReactNode; bare?: boolean; hasBlog?: boolean }) {
  const photos: HeroSlide[] = slides.flatMap((s) => (s.src ? [{ src: s.src, alt: locale === "ja" ? s.altJa : s.altEn, credit: s.credit, unoptimized: true }] : []));
  return (
    // data-cover: like a course page's photo, the picture runs behind the status bar of the installed app (globals.css).
    // data-hero-logo: the phone's top bar hides its own small logo over this one (globals.css).
    <section data-cover data-hero-logo={bare ? "" : undefined} aria-labelledby="hero-title" className="overflow-hidden bg-surface">
      {bare ? (
        <div className="hidden items-center justify-between gap-4 bg-paper px-4 py-2 @[42rem]:flex [&_select]:min-h-11">
          <LocaleSelect />
          <QuickLinks hasBlog={hasBlog} bar />
        </div>
      ) : null}
      {/* The line and the logo sit in the middle of the photos. A first-time visitor gets a taller picture with the line set
          vertically (the reading register); a low screen keeps it across, still centred. */}
      <div className={`relative ${bare ? "h-80 @[42rem]:h-[27rem]" : "h-80 tall:h-[min(78svh,44rem)] @[34rem]:h-96 @[42rem]:h-[30rem]"}`}>
        <HeroSlides slides={photos.length > 0 ? photos : [FALLBACK]}>
          <div className="absolute inset-0 bg-black/40" />
          <div className={`absolute inset-0 mx-auto flex max-w-6xl flex-col items-center justify-center gap-5 px-12 py-6 ${bare ? "pb-4 pt-16 @[42rem]:pt-6" : ""} text-center`}>
            {/* The line and the title are one block: set vertically on a tall screen (the line to the right of the title, as
                columns run right to left), across and centred on a low one. Signed in or not. */}
            {/* A greeting holds the visitor's name, of any length, so it is set across: a vertical column is capped at the picture's height
                and a long one broke mid-phrase ("adminさ / ん、こんに / ちは。") on a low window. Only the line alone is vertical. */}
            {/* The logo first and bigger (2026-11-18: too small under the line): the column already starts below the language menu
                and the photo dots, so a phone keeps them apart. The vertical line gives up the logo's height. */}
            {logo(bare ? "h-14 @[42rem]:h-24" : "h-20 @[42rem]:h-24")}
            {/* From @[34rem] (a tablet or a desktop) the picture is only 24-30rem tall, too low for the line set down at that size
                (it broke into scraps on a tablet, 2026-11-19), so there it runs across. */}
            <div className={`flex flex-col items-center gap-2 ${title || bare ? "" : "tall:block tall:max-h-[calc(100%-9.5rem)] tall:tracking-[0.04em] tall:[writing-mode:vertical-rl] @[34rem]:flex! @[34rem]:max-h-none! @[34rem]:tracking-normal! @[34rem]:[writing-mode:horizontal-tb]!"}`}>
              {title ? (
                <p className="font-serif text-lg font-bold text-white [text-shadow:0_1px_6px_rgb(0_0_0/0.7)] tall:ml-4 @[34rem]:text-xl">{line}</p>
              ) : null}
              <h1 id="hero-title" className="font-serif text-3xl font-bold leading-snug text-white [text-shadow:0_1px_8px_rgb(0_0_0/0.7)] @[34rem]:text-4xl @[42rem]:text-5xl">
                <span className="sr-only">
                  <Trans>葛城修験</Trans>{" "}
                </span>
                {title ?? line}
              </h1>
            </div>
          </div>
        </HeroSlides>
        {/* The first screen has no language question any more: the language sits at the top left of the photo (the photo's progress
            dots are top right), as one drop-down rather than two buttons so it keeps clear of the vertical line (2026-11-17). On a tablet
            it lines up with the メニュー button (same top and height). */}
        {bare ? (
          <div className="absolute left-3 top-[calc(0.75rem+var(--top-clear))] z-10 md:top-[calc(0.25rem+var(--top-clear))] md:[&_select]:min-h-11 @[42rem]:hidden">
            <LocaleSelect />
          </div>
        ) : null}
      </div>
      {bare ? <QuickLinks hasBlog={hasBlog} className="bg-paper @[42rem]:hidden" /> : null}
      {bare ? null : <div className="pattern-shippo">
      {children ? <div className="mx-auto max-w-6xl py-6 @[34rem]:px-6">{children}</div> : (
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-5 py-6 text-center @[34rem]:px-10 @[42rem]:flex-row @[42rem]:justify-between @[42rem]:text-left">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link href="/register" className={primary}>
            <Trans>新規登録</Trans>
          </Link>
          <Link href="/routes" className={secondary}>
            <Trans>コースを探す</Trans>
          </Link>
        </div>
        <p className="text-lg opacity-80">
          <Trans>登録済みの方は</Trans>{" "}
          <Link href="/login" className="tap-target inline-flex items-center font-bold underline underline-offset-4">
            <Trans>ログイン</Trans>
          </Link>
        </p>
      </div>
      )}
      </div>}
    </section>
  );
}
