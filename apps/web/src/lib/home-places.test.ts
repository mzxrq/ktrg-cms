import { expect, test } from "bun:test";
import type { RouteDetail } from "./content";
import { courseHook, placesToShow } from "./home-places";

const spot = (id: string, more = {}) => ({ id, status: "open", kind: "temple", photoUrl: `https://x/${id}.jpg`, ...more });
const course = (spots: object[]) => [{ spots }] as unknown as RouteDetail[];

test("five open places with photos, never a station or a closed place, and none at all when there are too few", () => {
  const five = ["a", "b", "c", "d", "e"].map((id) => spot(id));
  expect(placesToShow(course([spot("s", { kind: "station" }), spot("x", { status: "closed" }), spot("n", { photoUrl: null }), ...five, spot("f")])).map((s) => s.id)).toEqual(["a", "b", "c", "d", "e"]);
  expect(placesToShow(course(five.slice(1)))).toEqual([]);
});

test("a course's card carries the first sentence of its history, without marks", () => {
  const route = { historyJa: "**大和葛城山**の麓は、古代史が彩る地です。次の文。", historyEn: "The foot of **Mt. Katsuragi** is old. Next." };
  expect(courseHook(route, "ja")).toBe("大和葛城山の麓は、古代史が彩る地です。");
  expect(courseHook(route, "en")).toBe("The foot of Mt. Katsuragi is old.");
  expect(courseHook({ historyJa: null, historyEn: null }, "ja")).toBeNull();
});
