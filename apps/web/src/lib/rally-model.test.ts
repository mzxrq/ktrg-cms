import { describe, expect, test } from "bun:test";
import {
  isSoon,
  nextSlot,
  stampedNumbers,
  type RallyItem,
} from "./rally-model";

const slots = (flags: boolean[]) =>
  flags.map((stamped, i) => ({ id: `s${i + 1}`, number: i + 1, nameJa: `場所${i + 1}`, nameEn: null, stamped }));

const rally = (over: Partial<RallyItem> & { id: string }): RallyItem => ({
  kind: "course",
  order: 1,
  nameJa: over.id,
  nameEn: null,
  routeId: null,
  routeIds: [],
  total: 3,
  stamped: 0,
  lastStampedAt: null,
  slots: slots([false, false, false]),
  ...over,
});

const c1 = rally({ id: "c1", order: 1, lastStampedAt: "2026-10-12T15:10:00+09:00" });
const c3 = rally({ id: "c3", order: 3, total: 0, slots: [], stamped: null });

describe("slots", () => {
  test("the next place is the first one not stamped; none when all are", () => {
    const r = rally({ id: "x", stamped: 2, slots: slots([true, true, false]) });
    expect(nextSlot(r)?.number).toBe(3);
    expect(nextSlot(rally({ id: "y", stamped: 3, slots: slots([true, true, true]) }))).toBeUndefined();
  });

  test("the stamped numbers, for the grid", () => {
    expect([...stampedNumbers(rally({ id: "x", slots: slots([true, false, true]) }))]).toEqual([1, 3]);
  });

  test("soon means no places", () => {
    expect(isSoon(c3)).toBe(true);
    expect(isSoon(c1)).toBe(false);
  });
});
