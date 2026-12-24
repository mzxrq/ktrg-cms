import { expect, test } from "bun:test";
import type { RouteDetail } from "./content";
import { courseHook, highlightsOf, placesAhead, placesToShow } from "./home-places";

const spot = (id: string, more = {}) => ({ id, status: "open", kind: "temple", photoUrl: `https://x/${id}.jpg`, ...more });
const course = (spots: object[]) => [{ spots }] as unknown as RouteDetail[];

test("five open places with photos, never a station or a closed place, and none at all when there are too few", () => {
  const five = ["a", "b", "c", "d", "e"].map((id) => spot(id));
  expect(placesToShow(course([spot("s", { kind: "station" }), spot("x", { status: "closed" }), spot("n", { photoUrl: null }), ...five, spot("f")])).map((s) => s.id)).toEqual(["a", "b", "c", "d", "e"]);
  expect(placesToShow(course(five.slice(1)))).toEqual([]);
});

test("a course's sights: five, else three, else none", () => {
  const sights = (n: number) => highlightsOf(course(["a", "b", "c", "d", "e", "f"].slice(0, n).map((id) => spot(id)).concat(spot("s", { kind: "station" })))[0]!).length;
  expect([6, 4, 2].map(sights)).toEqual([5, 3, 0]);
});

test("a course's card carries the first sentence of its history, without marks", () => {
  const route = { historyJa: "**大和葛城山**の麓は、古代史が彩る地です。次の文。", historyEn: "The foot of **Mt. Katsuragi** is old. Next." };
  expect(courseHook(route, "ja")).toBe("大和葛城山の麓は、古代史が彩る地です。");
  expect(courseHook(route, "en")).toBe("The foot of Mt. Katsuragi is old.");
  expect(courseHook({ historyJa: null, historyEn: null }, "ja")).toBeNull();
});

test("the places ahead: open ones with a photo and no stamp yet, without the next one or a station; five, else three", () => {
  const slots = [spot("done", { stamped: true }), spot("next"), spot("s", { kind: "station" }), spot("a"), spot("b"), spot("c"), spot("d")].map((s) => ({ spot: s }) as never);
  expect(placesAhead(slots, "next").map((s) => s.id)).toEqual(["a", "b", "c"]);
  expect(placesAhead(slots.slice(0, 5), "next")).toEqual([]);
});
