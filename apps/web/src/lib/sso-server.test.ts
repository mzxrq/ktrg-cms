import { expect, test } from "bun:test";
import { inOrder } from "./sso-server";

test("LINE comes first, and an unknown or broken list gives no button", () => {
  expect(inOrder(["google", "apple", "line", "other"])).toEqual(["line", "google", "apple"]);
  expect(inOrder(undefined)).toEqual([]);
});
