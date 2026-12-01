import { expect, test } from "bun:test";
import { slotPositions } from "./slots";

test("every place has its own slot unless it is joined to the one before", () => {
  expect(slotPositions(["a", "b", "c"])).toEqual([1, 2, 3]);
  expect(slotPositions(["m2", "m3a", "m3b", "m4"], new Set(["m3b"]))).toEqual([1, 2, 2, 3]);
});

test("a joined first place still starts at 1, and joins can run on", () => {
  expect(slotPositions(["a", "b"], new Set(["a"]))).toEqual([1, 2]);
  expect(slotPositions(["a", "b", "c"], new Set(["b", "c"]))).toEqual([1, 1, 1]);
});
