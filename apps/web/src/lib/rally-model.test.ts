import { describe, expect, test } from "bun:test";
import { isSoon, type RallyItem } from "./rally-model";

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
  test("soon means no places", () => {
    expect(isSoon(c3)).toBe(true);
    expect(isSoon(c1)).toBe(false);
  });
});
