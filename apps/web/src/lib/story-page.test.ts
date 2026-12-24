import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { STORY_COURSES, STORY_PHOTOS, STORY_SECTIONS } from "./story-text";

// 2026-12-24 (user): /story is told in chapters with the team's photos, and moves as it is read.
const page = readFileSync(join(import.meta.dir, "..", "app", "(public)", "story", "page.tsx"), "utf8");

test("the story keeps its own grounds and drawings, and moves through StoryMotion, which gives everything back when it cannot run", () => {
  for (const kept of ["story-ground-sea", "<KuzuVine", "<Waves", "outro-mountains"]) expect(page).toContain(kept);
  expect(page).toMatch(/<StoryMotion/);
  // The words are their own ground: started from the chapter's top, they would be over before a phone reached them.
  expect(page).toMatch(/<div data-ground /);
  expect(page).not.toMatch(/<section[^>]*data-ground/);
  expect(page).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(/);
});

test("every chapter opens with a photo that is there, with a caption in both languages and a credit", () => {
  STORY_SECTIONS.forEach((_, i) => expect(STORY_PHOTOS.some((p) => p.chapter === i)).toBe(true));
  for (const p of STORY_PHOTOS) {
    expect(existsSync(join(import.meta.dir, "..", "..", "public", p.src))).toBe(true);
    expect(p.caption.ja && p.caption.en && p.credit).toBeTruthy();
  }
});

test("the sea chapter says when the first mound is closed, and two chapters lead on to a course", () => {
  expect(page).toMatch(/i === SEA \? <FirstMoundClosed/);
  expect(page).toMatch(/status !== "closed"\) return null/);
  expect(Object.values(STORY_COURSES)).toEqual([1, 16]);
});

test("every word still comes from lib/story-text.ts and the credit line stays", () => {
  expect(page).toContain("STORY_SECTIONS");
  expect(page).toContain("STORY_SOURCE_URL");
  expect(page).toMatch(/<h1\b/);
});

test("everything StoryMotion brings in is hidden beforehand by the same marks, and shown without a script and on paper", () => {
  const read = (...p: string[]) => readFileSync(join(import.meta.dir, "..", ...p), "utf8");
  const motion = read("components", "landing", "StoryMotion.tsx");
  const css = read("app", "globals.css");
  const noscript = /<noscript>[\s\S]*<\/noscript>/.exec(motion)![0];
  const print = css.slice(css.indexOf("The landing and /story reveal"));
  for (const mark of ["[data-open]", "[data-stamp]", "[data-draw]"]) {
    expect(motion).toContain(`"${mark}": {`);
    expect(/\.story-pending :is\(([^{]*)\{/.exec(css)![1]).toContain(mark);
    expect(noscript).toContain(mark);
    expect(print.slice(0, 600)).toContain(mark);
  }
});
