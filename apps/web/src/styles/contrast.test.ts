import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Reads the color tokens straight from globals.css so the contrast promise
// is enforced against what actually ships, for both palettes.
const css = readFileSync(join(import.meta.dir, "../app/globals.css"), "utf8");

function tokens(block: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const match of block.matchAll(/--color-([a-z-]+): *(#[0-9a-fA-F]{6})/g)) {
    found[match[1] as string] = match[2] as string;
  }
  return found;
}

// Text between a marker and the closing brace of its top-level block.
function block(marker: string): string {
  const start = css.indexOf(marker);
  if (start < 0) throw new Error(`globals.css has no ${marker}`);
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(start, i + 1);
  }
  throw new Error(`unterminated block: ${marker}`);
}

const palettes: Record<string, Record<string, string>> = {
  light: tokens(block("@theme")),
  dark: tokens(block("@media (prefers-color-scheme: dark)")),
  // The theme switch's forced palettes (data-theme on <html>).
  darkForced: tokens(block(':root[data-theme="dark"]')),
  lightForced: tokens(block(':root[data-theme="light"]')),
};
// The admin screens replace some tokens (html[data-admin], 2026-12-07); the rest are the visitor's.
palettes.adminLight = { ...palettes.light!, ...tokens(block("html:root[data-admin] {")) };
palettes.adminDark = { ...palettes.dark!, ...tokens(block('html:root[data-admin][data-theme="dark"]')) };
// There, muted text may be 4.5:1 (user, 2026-12-07).
const adminText = new Set(["muted"]);

describe("theme switch", () => {
  test("a forced dark palette equals the automatic dark palette", () => {
    expect(palettes.darkForced).toEqual(palettes.dark!);
  });

  test("a forced light palette equals the default light palette", () => {
    expect(palettes.lightForced).toEqual(palettes.light!);
  });
});

function channel(hex: string, start: number) {
  const value = parseInt(hex.slice(start, start + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string) {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

function ratio(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const names = ["accent", "brand", "brand-strong", "caution", "create", "danger", "goal", "google", "google-line", "ink", "lift", "line", "line-green", "moss", "muted", "night", "on-brand", "on-brand-strong", "on-create", "on-goal", "on-google", "on-line-green", "on-night", "on-rail", "on-ruri", "on-sea", "on-selected", "on-shu", "paper", "rail", "rail-mark", "ruri", "sea", "selected", "shu", "surface"];

// Text must reach WCAG AAA (7:1).
const text: [string, string][] = [
  ["ink", "paper"],
  ["ink", "surface"],
  ["ink", "lift"],
  ["muted", "paper"],
  ["muted", "surface"],
  ["accent", "paper"],
  ["accent", "surface"],
  ["danger", "paper"],
  ["danger", "surface"],
  ["paper", "ink"], // selected state
  ["moss", "paper"],
  ["moss", "surface"],
  ["paper", "moss"], // label on a moss fill
  ["on-ruri", "ruri"], // Start / Goal badge
  ["on-night", "night"], // the dark band of a reading page
  ["on-rail", "rail"], // the sidebar and menu panel (follows the theme)
  ["on-sea", "sea"], // the story's sea chapter
  ["on-selected", "selected"], // a selected or active control: selected is ink, doing is red
  ["on-brand-strong", "brand-strong"], // course and stop numbers on the red
  ["on-create", "create"], // the admin's green 新しい… buttons
  ["on-google", "google"], // Google's sign-in button (Google's own colours)
];

// Borders and the focus ring must reach 3:1 (WCAG 1.4.11).
const parts: [string, string][] = [
  ["line", "paper"],
  ["line", "surface"],
  ["accent", "paper"],
  ["accent", "surface"],
  ["shu", "paper"], // the seal against the page
  ["shu", "surface"],
  ["moss", "paper"], // progress bar fill
  ["caution", "paper"], // warning icon and border
  ["caution", "surface"],
  ["brand-strong", "paper"], // a number badge stands out from the page
  ["brand-strong", "surface"],
  ["selected", "surface"], // the active tab against the tab bar
  ["google-line", "google"], // the edge of Google's white button
];

// The numeral inside a stamped seal: large bold text, held to 4.5:1.
const seal: [string, string][] = [["on-shu", "shu"]];

// Words on the brand red (#CC6256, chosen by the team): action buttons and banners. Only
// large bold text may sit on it (WCAG large text needs 3:1; white on this red is about 3.85:1), so
// every such label must be text-lg bold or bigger. Small text uses the deep "accent" red instead.
const onBrand: [string, string][] = [["on-brand", "brand"]];

// The brand red as a plain fill against the page (banners, buttons): the words on it name the
// control, so the fill is decoration and is held to 2.5:1 only (on white it is 3.85:1). Borders and inputs use "line".
const brandFill: [string, string][] = [
  ["brand", "paper"],
  ["brand", "surface"],
];

// LINE's login button: LINE's guidelines allow only white on #06C755 (about 2.3:1). The user chose the official button over
// our contrast rule (2026-11-20), so this pair is held to LINE's exact colours instead of a ratio. Nothing else may use it.
const lineButton: [string, string][] = [["on-line-green", "line-green"]];

// The Goal badge (orange, large bold words): held to 4.5:1.
const goalBadge: [string, string][] = [["on-goal", "goal"]];

for (const [scheme, colors] of Object.entries(palettes)) {
  describe(`${scheme} palette`, () => {
    test("defines every token", () => {
      expect(Object.keys(colors).sort()).toEqual(names);
    });

    const pair = (foreground: string, background: string) => {
      const fg = colors[foreground];
      const bg = colors[background];
      if (!fg || !bg) throw new Error(`missing color token: ${foreground} or ${background}`);
      return ratio(fg, bg);
    };

    for (const [foreground, background] of text) {
      const least = scheme.startsWith("admin") && adminText.has(foreground) ? 4.5 : 7;
      test(`${foreground} on ${background} is at least ${least}:1`, () => {
        expect(pair(foreground, background)).toBeGreaterThanOrEqual(least);
      });
    }

    for (const [foreground, background] of parts) {
      test(`${foreground} against ${background} is at least 3:1`, () => {
        expect(pair(foreground, background)).toBeGreaterThanOrEqual(3);
      });
    }

    for (const [foreground, background] of onBrand) {
      // The admin's buttons carry small words on its primary red: 7:1 there.
      const least = scheme.startsWith("admin") ? 7 : 3.5;
      test(`${foreground} on ${background} (button label) is at least ${least}:1`, () => {
        expect(pair(foreground, background)).toBeGreaterThanOrEqual(least);
      });
    }

    for (const [foreground, background] of brandFill) {
      test(`${foreground} fill against ${background} is at least 2.5:1`, () => {
        expect(pair(foreground, background)).toBeGreaterThanOrEqual(2.5);
      });
    }

    for (const [foreground, background] of lineButton) {
      test(`${foreground} on ${background} is exactly LINE's white on #06C755`, () => {
        expect([colors[foreground], colors[background]]).toEqual(["#ffffff", "#06c755"]);
      });
    }

    for (const [foreground, background] of goalBadge) {
      test(`${foreground} on ${background} (large bold label) is at least 4.5:1`, () => {
        expect(pair(foreground, background)).toBeGreaterThanOrEqual(4.5);
      });
    }

    for (const [foreground, background] of seal) {
      test(`${foreground} on ${background} (seal numeral) is at least 4.5:1`, () => {
        expect(pair(foreground, background)).toBeGreaterThanOrEqual(4.5);
      });
    }
  });
}

// The map stays light in dark mode, so its course dots use fixed colours, not the tokens.
describe("course dots on the map", () => {
  const dots: [string, string, string][] = [
    ["plain", "#2b2523", "#fcfaf5"],
    ["done", "#ffffff", "#8e2a21"],
    ["soon", "#463f3b", "#dcd7d0"],
  ];
  test.each(dots)("%s: the number reaches 7:1", (_, number, disc) => {
    expect(css).toContain(number);
    expect(css).toContain(disc);
    expect(ratio(number, disc)).toBeGreaterThanOrEqual(7);
  });
});
