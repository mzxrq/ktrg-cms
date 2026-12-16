import { describe, expect, test } from "bun:test";
import { parseConsent, tagAllowedOn } from "./analytics-consent";

describe("analytics consent", () => {
  test("reads the saved choice; anything else is no choice", () => {
    expect(parseConsent("a=1; analytics-consent=granted", false)).toBe("granted");
    expect(parseConsent("analytics-consent=denied", false)).toBe("denied");
    expect(parseConsent("analytics-consent=yes", false)).toBeNull();
    expect(parseConsent("", false)).toBeNull();
  });

  test("Global Privacy Control is always no, whatever the cookie says", () => {
    expect(parseConsent("analytics-consent=granted", true)).toBe("denied");
    expect(parseConsent("", true)).toBe("denied");
  });

  test("sign-in and personal pages never load the tag", () => {
    for (const p of ["/login", "/register", "/restore", "/password/undo", "/profile", "/settings/devices", "/bookmarks", "/welcome"]) expect(tagAllowedOn(p)).toBe(false);
    for (const p of ["/", "/map", "/routes/1", "/privacy", "/passwords-are-not-a-page-but-prefix-safe"]) expect(tagAllowedOn(p)).toBe(true);
  });
});
