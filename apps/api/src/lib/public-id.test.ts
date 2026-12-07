import { describe, expect, test } from "bun:test";
import { publicIdFor } from "./public-id";

describe("publicIdFor", () => {
  test("counts up from 10000000 (shown 1000-0000), the same arithmetic as the database default", () => {
    expect([1, 2, 3].map(publicIdFor)).toEqual(["10000000", "10000001", "10000002"]);
  });

  test("is always 8 digits up to the last number", () => {
    for (const n of [1, 1000, 90_000_000]) expect(publicIdFor(n)).toMatch(/^\d{8}$/);
  });
});
