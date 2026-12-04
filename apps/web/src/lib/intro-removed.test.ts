import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

// The language-and-install screen that covered a first visit is gone (decision 2026-11-11, docs/landing-story-design.md):
// the home page is the introduction, the language button sits on its first photo and the install bar comes later.
const src = join(import.meta.dir, "..");

test("the intro flow is gone", () => {
  expect(existsSync(join(src, "components", "IntroFlow.tsx"))).toBe(false);
  const layout = readFileSync(join(src, "app", "(public)", "layout.tsx"), "utf8");
  expect(layout).not.toMatch(/IntroFlow|jar\.has\("intro"\)|helpFor/);
});

test("the install steps live on their own and the later bar uses them", () => {
  expect(existsSync(join(src, "components", "InstallSteps.tsx"))).toBe(true);
  expect(readFileSync(join(src, "components", "InstallNudge.tsx"), "utf8")).toContain("InstallSteps");
});

// Review finding (2026-11-11): InstallSteps reads navigator.userAgent, which differs on the server (Node's own `navigator`),
// so it must only be drawn after the visitor has asked for it, never in the first render.
test("the install steps are drawn only after the visitor asks", () => {
  const nudge = readFileSync(join(src, "components", "InstallNudge.tsx"), "utf8");
  expect(nudge).toMatch(/asked\s*\?\s*<InstallSteps/);
});

// Review finding: the bar must not sit over the stamp button, the outbox or the navigation toast, and the first photo must be
// as tall in English as in Japanese (the line wraps to four lines in English and the language buttons would sit on it).
// 2026-12-04 (user): the home banner is short, a third of a phone screen and 27rem on a desktop, still one height in every language.
test("the hero is as tall in every language when it is the journey's first screen", () => {
  const hero = readFileSync(join(src, "components", "landing", "LandingHero.tsx"), "utf8");
  expect(hero).toMatch(/bare\s*\?\s*"h-80 @\[42rem\]:h-\[27rem\]"/);
});

// 2026-11-12, real iPhone on its side (about 390 px tall): the sticky stage is one screen tall, so the story words were cut
// off and the ridge sat below the fold, out of reach. A screen shorter than 38rem keeps the stacked page (every word and the
// whole ridge in reading order); it is a media query, so turning the phone swaps between the two without a reload.
test("the scroll scene runs only on a screen tall enough to hold a beat", () => {
  const scene = readFileSync(join(src, "components", "landing", "JourneyScene.tsx"), "utf8");
  // The query itself lives in one place (lib/landing-desktop.ts) and the scene uses it.
  expect(scene).toMatch(/mm\.add\(mode === "scene" \? SCENE_QUERY/);
  expect(readFileSync(join(src, "lib", "landing-desktop.ts"), "utf8")).toMatch(/\(prefers-reduced-motion: no-preference\) and \(min-height: 38rem\)/);
});

// 2026-11-12, real iPhone: the logo bar that appeared after the first scroll stayed over the page (about 120 px of a phone
// screen) and added nothing, the tab bar has Home. On the signed-out home page the bar now shows only while the menu is open.
test("the home page's logo bar is not shown just because the visitor scrolled", () => {
  const header = readFileSync(join(src, "components", "SiteHeader.tsx"), "utf8");
  expect(header).not.toMatch(/setScrolled|SHOW_MENU_AFTER/);
  expect(header).toMatch(/const hidden = onLanding && !onMap && !open;/);
});

// 2026-11-12, real iPhone: in Japanese the vertical line is tall, so the logo under it sank onto the "スクロール" cue. The first
// photo keeps the cue's zone free, so the line and the logo are centred above it. 2026-11-17: the line sits 1.5rem lower on a phone
// (more room above it, the cue's zone unchanged) so it keeps clear of the language drop-down.
// 2026-12-04 (user): the banner is short and the quick access links follow it, so there is no scroll cue any more; the words
// still start below the language drop-down on a phone, and the line is set across (a vertical one does not fit the height).
// 2026-12-04 (user): the phone bar's small logo is hidden over the banner's big white one, and the quick access links go where asked.
test("the home banner hides the bar's logo and carries the quick access links", () => {
  const hero = readFileSync(join(src, "components", "landing", "LandingHero.tsx"), "utf8");
  expect(hero).toMatch(/data-hero-logo=\{bare \? "" : undefined\}/);
  expect(readFileSync(join(src, "app", "globals.css"), "utf8")).toMatch(/body:has\(\[data-hero-logo\]\) \.site-header-bar a\[href="\/"\] \{\s*visibility: hidden;/);
  const quick = readFileSync(join(src, "components", "landing", "QuickLinks.tsx"), "utf8").replace(/\r\n/g, "\n"); // a Windows checkout has CRLF
  for (const href of ['href="#story-title"', 'hasBlog ? (\n            <a href="#blog"', '<Link href="/blog"', 'href="/guide"', 'href="/sitemap"']) expect(quick).toContain(href);
  expect(readFileSync(join(src, "components", "landing", "Landing.tsx"), "utf8")).toContain("href={JAPAN_HERITAGE_URL}");
});

test("the short banner has no scroll cue and keeps its words clear of the language drop-down", () => {
  const hero = readFileSync(join(src, "components", "landing", "LandingHero.tsx"), "utf8");
  expect(hero).not.toMatch(/ScrollCue/);
  expect(hero).toMatch(/bare \? "pb-4 pt-16 @\[42rem\]:pt-6"/);
  expect(hero).toMatch(/\$\{bare \? "" : "tall:block/);
  // No greeting over the photos (2026-12-04, user), and the words stay inside the picture.
  expect(hero).not.toMatch(/title\?: ReactNode/);
  expect(hero).toMatch(/relative overflow-hidden \$\{bare/);
});
