import { describe, expect, test } from "bun:test";
import { isWebUrl } from "./format";
import { activeNotices, todayInJapan, type TrailNotice } from "./notices";
import { noticeHref } from "./notice-link";

test("a notice's read-more goes to its post or page, or nowhere", () => {
  expect(noticeHref({ post: { id: "p1", kind: "post", slug: null } })).toBe("/blog/p1");
  expect(noticeHref({ post: { id: "p2", kind: "page", slug: "closure" } })).toBe("/p/closure");
  expect(noticeHref({ post: { id: "p3", kind: "page", slug: null } })).toBeNull(); // a page without an address cannot be opened
  expect(noticeHref({ post: null })).toBeNull();
  expect(noticeHref({})).toBeNull(); // an older answer without the field
});

const make = (id: string, verifiedOn: string, expiresOn: string | null): TrailNotice => ({
  id,
  titleJa: id,
  titleEn: null,
  bodyJa: "",
  bodyEn: null,
  sourceUrl: "https://example.org/",
  sourceNameJa: "出典",
  sourceNameEn: null,
  verifiedOn,
  expiresOn,
  closure: false,
  routeId: null,
});

describe("activeNotices", () => {
  test("drops expired notices, keeps the expiry day itself and open-ended ones", () => {
    const list = [make("old", "2026-10-01", "2026-10-10"), make("last-day", "2026-10-02", "2026-10-16"), make("open", "2026-10-03", null)];
    expect(activeNotices(list, "2026-10-16").map((n) => n.id)).toEqual(["open", "last-day"]);
  });

  test("puts the most recently checked first and does not change the input", () => {
    const list = [make("a", "2026-10-01", null), make("b", "2026-10-09", null)];
    expect(activeNotices(list, "2026-10-16").map((n) => n.id)).toEqual(["b", "a"]);
    expect(list.map((n) => n.id)).toEqual(["a", "b"]);
  });

  test("a closure comes first even when it was checked long ago", () => {
    const list = [make("new", "2026-10-09", null), { ...make("shut", "2026-09-01", null), closure: true }];
    expect(activeNotices(list, "2026-10-16").map((n) => n.id)).toEqual(["shut", "new"]);
  });
});

test("todayInJapan uses Japan time, not UTC", () => {
  expect(todayInJapan(new Date("2026-10-16T16:00:00Z"))).toBe("2026-10-17");
});

test("only web links are rendered", () => {
  expect(isWebUrl("https://example.org")).toBe(true);
  expect(isWebUrl("javascript:alert(1)")).toBe(false);
});
