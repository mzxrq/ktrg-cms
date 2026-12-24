import { expect, test } from "bun:test";
import { BUILTIN_ORDER, chosenItems, defaultSections, editableList, LOCKED, move, newBlockId, parseHomeLayout, sectionsFor, withList, type HomeLayout, type HomeSection } from "./home-layout";

const ids = (l: HomeSection[]) => l.map((s) => s.id);
const text = (id: string, hidden = false): HomeSection => ({ kind: "text", id, hidden, heading: "h", body: "b" });

test("with no saved layout a visitor gets today's order, for either audience and any language", () => {
  expect(ids(sectionsFor(null, "first", "ja"))).toEqual([...BUILTIN_ORDER.first]);
  expect(ids(sectionsFor(null, "member", "de"))).toEqual(["walk", "story", "courses", "tourism", "before"]); // the film and the official links wait for an admin
  expect(ids(sectionsFor({}, "first", "en"))).toEqual([...BUILTIN_ORDER.first]); // saved, but nothing for this audience
});

test("a saved list is shown in its order without the hidden ones; a language with none borrows Japanese's order but not its added sections", () => {
  const layout: HomeLayout = { first: { ja: [...defaultSections("first").slice(0, 2), text("a"), text("b", true), ...defaultSections("first").slice(2)], en: [text("e")] } };
  expect(ids(sectionsFor(layout, "first", "ja")).slice(0, 4)).toEqual(["courses", "notices", "a", "journey"]);
  expect(ids(sectionsFor(layout, "first", "ja"))).not.toContain("b");
  expect(ids(sectionsFor(layout, "first", "en"))).toEqual(["e"]);
  expect(ids(sectionsFor(layout, "first", "th"))).toEqual([...BUILTIN_ORDER.first]);
  const moved: HomeLayout = { first: { ja: [text("a"), ...defaultSections("first").reverse()] } };
  expect(ids(sectionsFor(moved, "first", "en"))).toEqual([...BUILTIN_ORDER.first].reverse());
  expect(ids(editableList(moved, "first", "en"))).not.toContain("a");
  expect(sectionsFor(layout, "member", "ja")).toEqual(sectionsFor(null, "member", "ja"));
});

test("the editor's list starts from what visitors get, adds the page's new sections hidden, and keeps the locked ones shown", () => {
  expect(ids(editableList(null, "member", "ja"))).toEqual([...BUILTIN_ORDER.member]);
  const old: HomeLayout = { first: { ja: [{ kind: "builtin", id: "journey", hidden: false }, { kind: "builtin", id: "notices", hidden: true }] } };
  const list = editableList(old, "first", "ja");
  expect(list.find((s) => s.id === "notices")?.hidden).toBe(false);
  expect(list.find((s) => s.id === "blog")?.hidden).toBe(true);
  expect(list.find((s) => s.id === "before")?.hidden).toBe(false); // locked, added visible
  for (const id of LOCKED.first) expect(list.find((s) => s.id === id)?.hidden).toBe(false);
});

test("withList replaces one list and leaves the others", () => {
  const a = withList(null, "first", "ja", [text("a")]);
  const b = withList(a, "first", "en", [text("e")]);
  expect(b).toEqual({ first: { ja: [text("a")], en: [text("e")] } });
});

test("move, new ids, and the chosen posts (a draft is not on the public list, so it is not shown)", () => {
  expect(move([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
  expect(move([1, 2, 3], 2, 3)).toEqual([1, 2, 3]);
  expect(newBlockId([text("block-2")])).toBe("block-3");
  expect(chosenItems(["b", "x", "a"], [{ id: "a" }, { id: "b" }])).toEqual([{ id: "b" }, { id: "a" }]);
});

test("parseHomeLayout keeps lists of sections and drops junk", () => {
  expect(parseHomeLayout(null)).toBeNull();
  expect(parseHomeLayout("x")).toBeNull();
  expect(parseHomeLayout({ first: { ja: [text("a"), 5, { kind: 1 }] }, member: "no" })).toEqual({ first: { ja: [text("a")] } });
});
