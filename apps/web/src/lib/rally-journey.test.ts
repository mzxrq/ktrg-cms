import { describe, expect, test } from "bun:test";
import { walkTime } from "./rally-journey";

describe("walkTime", () => {
  test("splits minutes into hours and minutes", () => {
    expect(walkTime(150)).toEqual({ hours: 2, minutes: 30 });
    expect(walkTime(45)).toEqual({ hours: 0, minutes: 45 });
    expect(walkTime(120)).toEqual({ hours: 2, minutes: 0 });
  });
});
