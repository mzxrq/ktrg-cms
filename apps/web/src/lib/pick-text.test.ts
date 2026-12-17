import { describe, expect, test } from "bun:test";
import { pickPair } from "./pick-text";

describe("pickPair", () => {
  const pair = { ja: "コース", en: "Course", th: "เส้นทาง" };

  test("Japanese and English read their own text", () => {
    expect(pickPair(pair, "ja")).toBe("コース");
    expect(pickPair(pair, "en")).toBe("Course");
  });

  test("Thai reads the Thai, or the English when a text has none", () => {
    expect(pickPair(pair, "th")).toBe("เส้นทาง");
    expect(pickPair({ ja: "コース", en: "Course" }, "th")).toBe("Course");
  });

  test("other languages read the English, and Japanese when there is no English", () => {
    expect(pickPair(pair, "de")).toBe("Course");
    expect(pickPair({ ja: "コース", en: "" }, "en")).toBe("コース");
  });
});
