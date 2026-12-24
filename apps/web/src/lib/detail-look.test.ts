import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// 2026-11-12 (user): the course page and the rally page in the new look, matching the stop page: Mincho titles in the
// readable red, group titles with the brand bar, capsule panels.
const src = join(import.meta.dir, "..");
const read = (...p: string[]) => readFileSync(join(src, ...p), "utf8").replace(/\r\n/g, "\n");
const rally = () => read("app", "(public)", "rallies", "[id]", "page.tsx");
const routePage = () => read("app", "(public)", "routes", "[id]", "page.tsx");
const view = () => read("components", "RouteView.tsx");

test("the course title is Mincho in the readable red and keeps its furigana", () => {
  expect(view()).toMatch(/<h1 className="min-w-0 font-serif text-4xl font-bold leading-tight text-accent has-\[rt\]:pt-4">\n\s*<NameRuby title=\{title\} reading=\{route\.nameKana\} \/>/);
  expect(routePage()).toMatch(/<h1 className="font-serif text-3xl font-bold text-accent">/);
});

test("every group title on the course page has the brand bar", () => {
  const v = view();
  const folds = [...v.matchAll(/<Fold[^>]*title=\{<span className="([^"]*)">/g)].map((m) => m[1]);
  expect(folds.length).toBe(7);
  for (const c of folds) expect(c).toBe("border-l-4 border-brand pl-3 font-serif text-accent");
  expect(v).not.toMatch(/<Fold[^>]*title=\{<Trans>/);
  expect(v).not.toMatch(/<h2 className="text-xl font-bold">/);
});

// 2026-11-19: cards have small corners (rounded-lg, like the menu's lists), no longer 28px capsules.
test("course page panels have small corners", () => {
  for (const f of ["ElevationChart.tsx", "ElevationProfile.tsx", "RouteJourney.tsx", "RouteStats.tsx", "StopList.tsx", "OfflinePack.tsx"]) {
    expect(read("components", f)).not.toMatch(/rounded-(3xl|2xl|\[1\.75rem\])/);
  }
  expect(read("components", "ElevationChart.tsx")).toMatch(/rounded-lg bg-surface p-4/);
  expect(read("components", "ElevationProfile.tsx")).toMatch(/rounded-lg bg-surface p-4/);
  expect(read("components", "RouteJourney.tsx")).toMatch(/rounded-lg bg-surface p-4/);
  expect(read("components", "OfflinePack.tsx")).toMatch(/rounded-lg bg-surface p-4/);
  expect(read("components", "StopList.tsx")).toMatch(/overflow-hidden rounded-lg bg-surface/);
  // The next-course card and the not-ready note too.
  expect(routePage()).not.toMatch(/rounded-(3xl|2xl|\[1\.75rem\])/);
  expect(routePage()).toMatch(/rounded-lg bg-surface p-4 no-underline/);
});

// 2026-12-24 (user): the rally page is a part of the stamp book, not a second course page.
test("the rally page is the stamp book's: its headings and paper, no cover and no distance or time", () => {
  const r = rally();
  expect(r).toContain('<h1 className="font-serif text-3xl font-bold leading-snug text-accent">');
  for (const h2 of r.matchAll(/<h2 className=(\S+)>/g)) expect(h2[1]).toBe("{bookHeading}");
  expect(r).toContain("${bookPaper} flex flex-col items-center");
  expect(r).not.toMatch(/CoverPhoto|distanceKm|expectedTimeMin|RallyTrail/);
});

test("stamping stays on the rally page, and every seal opens its place in the book", () => {
  const r = rally();
  expect(r).toContain("<RallyNearbyStamp places={detail.places} held={held} locale={i18n.locale} rallyName={name} />");
  expect(r).toContain("<RallyBook pages={pages}>");
  expect(read("components", "StampGrid.tsx")).toContain("data-stop={s.id}");
  expect(read("components", "StampBook.tsx")).toContain("data-stop={p.id}");
});
