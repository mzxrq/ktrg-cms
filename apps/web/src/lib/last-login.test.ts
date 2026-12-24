import { expect, test } from "bun:test";
import { loginWayOf, loginWays } from "./last-login";

test("only our own ways in are read back", () => {
  for (const way of loginWays) expect(loginWayOf(way)).toBe(way);
  for (const raw of [null, "", "LINE", "<b>"]) expect(loginWayOf(raw)).toBeNull();
});
