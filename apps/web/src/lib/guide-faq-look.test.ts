import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { helpContent } from "./help-content";
import { helpWith } from "./page-content";

// 2026-11-12: the how-to-play guide and the FAQ share the new look: Mincho title in the readable red, capsule cards.
const src = join(import.meta.dir, "..");
const read = (...p: string[]) => readFileSync(join(src, ...p), "utf8").replace(/\r\n/g, "\n");

test("guide and FAQ titles are Mincho in the readable red", () => {
  const views = read("components", "pages", "PageViews.tsx");
  const faq = views.slice(views.indexOf("export function FaqView"), views.indexOf("const Paragraph"));
  expect(faq).toMatch(/<h1 className="font-serif text-3xl font-bold text-accent">/);
  expect(read("components", "pages", "GuideView.tsx")).toMatch(/<h1 className="font-serif text-4xl font-bold leading-snug text-accent">/);
});

// 2026-12-24 (user): the guide follows the day of a walk, with the problems met on the trail at its end.
test("the built-in guide has its parts, pictures and problems in both languages; an editor's has plain steps", () => {
  const [ja, en] = [helpContent("ja"), helpContent("en")];
  expect(en.steps.map((s) => [s.picture, !!s.part, s.link?.href])).toEqual(ja.steps.map((s) => [s.picture, !!s.part, s.link?.href]));
  for (const h of [ja, en]) {
    expect(h.steps.filter((s) => s.part)).toHaveLength(3);
    expect(h.faqs.filter((f) => f.onGuide)).toHaveLength(3);
  }
  const own = helpWith("ja", { title: "手引き", doc: { lead: [], sections: [{ heading: "一", paragraphs: ["文"] }], note: [] } }, null);
  expect(own.steps).toEqual([{ title: "一", text: "文" }]);
});

test("step and question cards are capsules without strokes", () => {
  const cards = read("components", "pages", "Cards.tsx");
  expect(cards).toMatch(/rounded-lg bg-surface/);
  expect(cards).not.toMatch(/rounded-3xl|border-2/);
});

test("the block editor's card wrapper matches the capsule card", () => {
  expect(read("components", "admin", "BlockEditor.tsx")).toMatch(/relative rounded-lg bg-surface p-5/);
});
