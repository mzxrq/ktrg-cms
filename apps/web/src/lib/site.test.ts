import { expect, test } from "bun:test";
import { SITE as API_SITE } from "../../../api/src/lib/site";
import { SITE, siteOrigin } from "./site";

test("the site address has no trailing slash and defaults to local development", () => {
  expect(siteOrigin({ SITE_URL: "https://example.com/" })).toBe("https://example.com");
  expect(siteOrigin({ SITE_URL: "https://example.com" })).toBe("https://example.com");
  expect(siteOrigin({})).toBe("http://localhost:3000");
});

test("the web and the API agree on the app's name and time zone", () => {
  expect(SITE).toEqual({ name: API_SITE.name, timeZone: API_SITE.timeZone });
});
