import { expect, test } from "bun:test";
import type { PublicRally } from "./api-content-types";
import { boundMounds, CHAPTERS, kanjiDate, kanjiNumber, moundRallyOf, nameOnly, newestFirst, whereOf } from "./stamp-book";

const place = (id: string, slot: number, nameJa: string) => ({ id, routeId: "r", nameJa, nameEn: null, slot });
const rally = (places: PublicRally["places"], id = "m"): PublicRally => ({ id, kind: "places", nameJa: "x", nameEn: null, sortOrder: 1, places, courses: [] });
const mounds = rally([place("a", 1, "葛城第1経塚 （友ヶ島・序品）"), place("b1", 3, "大福山・譬喩品"), place("b2", 3, "雲山峰・譬喩品"), place("c", 22, "葛城第二十二経塚 (水越多和・嘱累品)")]);

test("the mound rally is known by its chapters, not by its title", () => {
  expect(moundRallyOf([rally([place("t", 1, "寺")], "other"), mounds])?.id).toBe("m");
  expect(moundRallyOf([rally([place("t", 1, "寺")])])).toBeUndefined();
});

test("28 mounds at their own numbers: held, open, closed, not published", () => {
  expect(new Set(CHAPTERS).size).toBe(28);
  const all = boundMounds(mounds, new Set(["a", "b1"]), new Set(["c"]));
  expect(all).toHaveLength(28);
  expect(all[0]).toEqual({ number: 1, chapter: "序品", state: "held", id: "a" });
  expect(all[1]).toEqual({ number: 2, chapter: "方便品", state: "soon", id: null });
  expect(all[2]).toMatchObject({ state: "open", id: "b2" }); // two places: one is not enough
  expect(all[21]).toMatchObject({ number: 22, chapter: "嘱累品", state: "closed", id: "c" });
});

test("newest first; pressed together, the mound leads; a place on two courses once", () => {
  const at = new Map([["shrine", "2026-12-20T01:00:00Z"], ["mound", "2026-12-20T01:00:00Z"], ["old", "2026-12-01T01:00:00Z"]]);
  const got = newestFirst([{ id: "old" }, { id: "shrine" }, { id: "mound" }, { id: "shrine" }, { id: "not" }], at, new Set(["mound"]));
  expect(got.map((s) => s.place.id)).toEqual(["mound", "shrine", "old"]);
});

test("numbers, dates and names as a stamp book writes them", () => {
  expect([1, 10, 11, 20, 23, 31].map(kanjiNumber)).toEqual(["一", "十", "十一", "二十", "二十三", "三十一"]);
  expect(kanjiDate("2026-12-19T15:00:00Z")).toBe("十二月二十日"); // already the 20th in Japan
  expect(nameOnly("中村家住宅　(奈良県御所市名柄)")).toBe("中村家住宅");
  expect(nameOnly("葛城第1経塚 （友ヶ島・序品）")).toBe("葛城第1経塚");
  expect(nameOnly("九品寺")).toBe("九品寺");
});

test("where a mound is: the brackets at its end, without the chapter", () => {
  expect(whereOf("葛城第1経塚 （友ヶ島・序品）", "序品")).toBe("友ヶ島");
  expect(whereOf("大福山・譬喩品", "譬喩品")).toBe("");
  expect(whereOf("1st Sutra Mound: Tomogashima Johon", "序品")).toBe("");
});
