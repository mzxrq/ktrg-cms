import { describe, expect, test } from "bun:test";
import { calendarWeeks, firstYearOf, monthDays, monthsBetween, percent, periodIndex, periods, pivot, stackByDay } from "./report";

describe("report tables", () => {
  test("periods: before, two years by quarter, the year by month (21 columns), and each month lands in its column", () => {
    const p = periods(2026);
    expect(p).toHaveLength(21);
    expect(p[0]).toEqual({ kind: "before", year: 2023 });
    expect(p[1]).toEqual({ kind: "quarter", year: 2024, q: 1 });
    expect(p[9]).toEqual({ kind: "month", year: 2026, m: 1 });
    expect(periodIndex("2021-05", p)).toBe(0);
    expect(periodIndex("2023-12", p)).toBe(0);
    expect(periodIndex("2024-03", p)).toBe(1);
    expect(periodIndex("2024-04", p)).toBe(2);
    expect(periodIndex("2025-12", p)).toBe(8);
    expect(periodIndex("2026-12", p)).toBe(20);
  });

  test("a month as Sunday-first weeks, blank before the 1st and after the last day", () => {
    const dec = calendarWeeks("2026-12"); // 2026-12-01 is a Tuesday
    expect(dec[0]).toEqual([null, null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
    expect(dec.at(-1)).toEqual(["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", null, null]);
    expect(dec).toHaveLength(5);
    const feb = calendarWeeks("2026-02"); // starts on a Sunday, 28 days: exactly four weeks
    expect(feb).toHaveLength(4);
    expect(feb[0]![0]).toBe("2026-02-01");
  });

  test("month choices run newest first across a year end, and a single month is one choice", () => {
    expect(monthsBetween("2025-11", "2026-02")).toEqual(["2026-02", "2026-01", "2025-12", "2025-11"]);
    expect(monthsBetween("2026-12", "2026-12")).toEqual(["2026-12"]);
    expect(monthsBetween("2027-01", "2026-12")).toEqual([]);
  });

  test("periods start at the first data: a site opened this year shows only its months", () => {
    expect(firstYearOf([], 2026)).toBe(2026);
    expect(firstYearOf(["2026-03", "2025-11"], 2026)).toBe(2025);
    const only = periods(2026, 2026);
    expect(only).toHaveLength(12);
    expect(only[0]).toEqual({ kind: "month", year: 2026, m: 1 });
    expect(periodIndex("2026-05", only)).toBe(4);
    expect(periodIndex("2025-12", only)).toBe(-1);
    const one = periods(2027, 2026);
    expect(one).toHaveLength(16);
    expect(periodIndex("2026-11", one)).toBe(3);
    expect(periodIndex("2027-01", one)).toBe(4);
  });

  test("pivot sums per item and column, skips months outside, sorts by total and names the unnamed", () => {
    const t = pivot(
      [
        { id: "a", name: "A", month: "2026-01", n: 1 },
        { id: "b", name: null, month: "2026-02", n: 5 },
        { id: "a", name: "A", month: "2026-01", n: 2 },
        { id: "a", name: "A", month: "2025-01", n: 9 },
      ],
      12,
      (m) => (m.startsWith("2026-") ? Number(m.slice(5)) - 1 : -1),
      "(名前なし)",
    );
    expect(t.rows.map((r) => [r.name, r.total])).toEqual([["(名前なし)", 5], ["A", 3]]);
    expect(t.totals.slice(0, 2)).toEqual([3, 5]);
    expect(t.total).toBe(8);
  });

  test("monthDays knows short months and leap years", () => {
    expect(monthDays("2026-02")).toHaveLength(28);
    expect(monthDays("2028-02")).toHaveLength(29);
    expect(monthDays("2026-12").at(-1)).toBe("2026-12-31");
  });

  test("stackByDay keeps the biggest, merges the rest, fills every day", () => {
    const days = ["2026-12-01", "2026-12-02"];
    const s = stackByDay(
      [
        { day: "2026-12-01", key: "Chrome", views: 5 },
        { day: "2026-12-01", key: "Safari", views: 3 },
        { day: "2026-12-02", key: "Edge", views: 1 },
        { day: "2026-12-02", key: "Firefox", views: 1 },
      ],
      days,
      3,
      "その他",
    );
    expect(s.keys).toEqual([{ key: "Chrome", total: 5 }, { key: "Safari", total: 3 }, { key: "その他", total: 2 }]);
    expect(s.byDay).toEqual([{ day: "2026-12-01", values: [5, 3, 0] }, { day: "2026-12-02", values: [0, 0, 2] }]);
    // Few enough categories: all kept, no rest.
    expect(stackByDay([{ day: "2026-12-01", key: "mobile", views: 1 }], days, 3, "x").keys).toEqual([{ key: "mobile", total: 1 }]);
  });

  test("percent has one decimal and never divides by zero", () => {
    expect(percent(2, 527)).toBe("0.4%");
    expect(percent(0, 0)).toBe("0.0%");
  });
});
