import { expect, test } from "bun:test";
import { postLinks } from "./post-link";

test("posts link to the blog and pages to /p/<address>; a page without an id (an older answer) is left out", () => {
  const links = postLinks([{ id: "a", titleJa: "記事", titleEn: null, publishedOn: "2026-12-01" }], [{ id: "b", slug: "access", titleJa: "ページ", titleEn: "Page" }, { slug: "old", titleJa: "x", titleEn: null }]);
  expect(links.map((l) => [l.id, l.href, l.publishedOn])).toEqual([["a", "/blog/a", "2026-12-01"], ["b", "/p/access", null]]);
});
