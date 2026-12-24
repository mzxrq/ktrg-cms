import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// 2026-11-12 (user): rally, blog and bookmarks look like the course list (capsules with 1.75rem corners, no panel strokes),
// and the home page's blog block joins the ground above instead of standing as a raised panel.
const src = join(import.meta.dir, "..");
const read = (...p: string[]) => readFileSync(join(src, ...p), "utf8");

test("bookmarks and empty states are capsules without strokes", () => {
  expect(read("components", "BookmarkList.tsx")).toMatch(/rounded-lg bg-surface/);
  expect(read("components", "EmptyState.tsx")).not.toMatch(/border-2/);
});

test("the bookmarks heading is in the readable red, as on the course list", () => {
  expect(read("app", "(public)", "bookmarks", "page.tsx")).toMatch(/font-serif text-3xl font-bold text-accent/);
});

// 2026-12-24 (user approved the drawing): a post's headline stands beside a clear photo, never over a faded one, the topics wrap,
// and who took the cover photo shows only in the large view.
test("the blog: clear photos, topics in sight, and the photo credit in the large view", () => {
  expect(read("components", "blog", "PostRow.tsx")).not.toMatch(/bg-linear|line-clamp/);
  expect(read("components", "blog", "TagChips.tsx")).toMatch(/flex-wrap/);
  const post = read("app", "(public)", "blog", "[id]", "page.tsx");
  expect(post).toMatch(/<Zoomable photos=\{\[\{ src: post\.coverPhotoUrl[^\n]*credit: post\.coverCredit/);
  expect(post).not.toMatch(/CreditCaption|CreditToggle/);
});

test("the home page's blog block has no raised panel", () => {
  const card = read("components", "landing", "BlogCard.tsx");
  expect(card).not.toMatch(/rounded-3xl bg-surface p-5/);
  expect(card).toMatch(/<section id="blog" className="mx-auto w-full max-w-5xl scroll-mt-6 px-5/);
});

// 2026-12-24 (user's screenshot): the live site has no image resizer, so a photo in public/ must be asked for by its own address.
test("photos are not sent through the image resizer", () => {
  expect(readFileSync(join(import.meta.dir, "..", "..", "next.config.ts"), "utf8")).toMatch(/images: \{ unoptimized: true \}/);
});
