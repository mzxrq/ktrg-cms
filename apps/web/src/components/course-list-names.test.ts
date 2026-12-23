import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// 2026-11-12 (user): the course name on /routes always carries its reading, whatever the furigana setting says, because the
// kanji of a name are hard for some Japanese readers too. NameRuby draws the typed reading (nameKana) as <ruby> itself, which
// the page-wide furigana layer leaves alone, and falls back to the plain name when there is no reading or the page is English.
test("the course names in the list are drawn with their typed reading", () => {
  for (const file of ["SoonCourses.tsx", "landing/CourseCards.tsx"]) {
    expect(readFileSync(join(import.meta.dir, file), "utf8")).toContain("<NameRuby title={pickText(locale, route.nameJa, route.nameEn)} reading={route.nameKana} />");
  }
});
