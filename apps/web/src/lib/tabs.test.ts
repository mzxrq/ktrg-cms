import { expect, test } from "bun:test";
import { isTabActive, isTabPage, nextQuery } from "./tabs";

const tabs = [{ path: "/" }, { path: "/map" }, { path: "/routes" }, { path: "/rallies" }];

test("a tab's own page, with or without a trailing slash, is a tab page; a page under it is not", () => {
  for (const p of ["/", "/map", "/map/", "/routes", "/rallies/"]) expect(isTabPage(tabs, p)).toBe(true);
  for (const p of ["/routes/r2", "/spots/x", "/blog", "/mapx"]) expect(isTabPage(tabs, p)).toBe(false);
});

test("home is lit only on itself, the other tabs for their whole section", () => {
  expect([isTabActive("/", "/"), isTabActive("/", "/blog")]).toEqual([true, false]);
  expect([isTabActive("/routes", "/routes/r2"), isTabActive("/routes", "/rallies")]).toEqual([true, false]);
});

test("signing in leads back to the page it was started from, but never to the login or register page", () => {
  expect(nextQuery("/blog/p1")).toBe("?next=%2Fblog%2Fp1");
  expect([nextQuery("/login"), nextQuery("/register/")]).toEqual(["", ""]);
});
