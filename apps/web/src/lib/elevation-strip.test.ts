import { describe, expect, test } from "bun:test";
import { stripPaths } from "./elevation-strip";

describe("stripPaths", () => {
  const profile = { dist: [0, 500, 1000], ele: [100, 200, 100], totalM: 1000, min: 100, max: 200 };
  test("the line runs start to end, high points at the top, and the area closes along the bottom", () => {
    const { line, area } = stripPaths(profile, 100, 40);
    expect(line).toBe("M0.0 40.0L50.0 0.0L100.0 40.0");
    expect(area).toBe(`${line}L100 40L0 40Z`);
  });
  test("a flat course does not divide by zero", () => {
    expect(stripPaths({ ...profile, ele: [5, 5, 5], min: 5, max: 5 }, 10, 10).line).toBe("M0.0 10.0L5.0 10.0L10.0 10.0");
  });
});
