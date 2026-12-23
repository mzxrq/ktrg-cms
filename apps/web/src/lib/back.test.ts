import { expect, test } from "bun:test";
import { stepsBack } from "./back";

const at = (...paths: string[]) => paths.map((p) => `https://example.jp${p}`);

test("back goes to the page before", () => {
  expect(stepsBack(at("/", "/map", "/spots/a"), 2)).toBe(1);
});
test("jumps and filters on the same page are passed over", () => {
  expect(stepsBack(at("/routes", "/routes/1", "/routes/1#map", "/routes/1?x=1"), 3)).toBe(3);
});
test("no page before: nothing to go back to", () => {
  expect(stepsBack(at("/routes/1"), 0)).toBe(0);
  expect(stepsBack(at("/routes/1", "/routes/1#map"), 1)).toBe(0);
  expect(stepsBack([null, ...at("/map")], 1)).toBe(0);
});
