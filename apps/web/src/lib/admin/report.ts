// The monthly report's tables and charts, as plain data (tested in report.test.ts). The page draws them.

/** A column of a by-period table: everything before a year, a quarter, or a month. */
export type Period = { kind: "before"; year: number } | { kind: "quarter"; year: number; q: number } | { kind: "month"; year: number; m: number };

/**
 * The periods of the sample report, for a report in `year`: up to three years before in one column, the two years before by
 * quarter, and the year itself by month. Nothing before `firstYear` (the first data), so a new site shows only its own years.
 */
export function periods(year: number, firstYear = year - 3): Period[] {
  const quarters = (y: number) => [1, 2, 3, 4].map((q) => ({ kind: "quarter" as const, year: y, q }));
  const before: Period[] = firstYear <= year - 3 ? [{ kind: "before", year: year - 3 }] : [];
  for (let y = Math.max(firstYear, year - 2); y < year; y++) before.push(...quarters(y));
  return [...before, ...Array.from({ length: 12 }, (_, i) => ({ kind: "month" as const, year, m: i + 1 }))];
}

/** Which of `columns` (from `periods`) a month (YYYY-MM) falls in; -1 for none. */
export function periodIndex(month: string, columns: Period[]): number {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return columns.findIndex((p) => (p.kind === "before" ? y <= p.year : p.kind === "quarter" ? y === p.year && Math.ceil(m / 3) === p.q : y === p.year && m === p.m));
}

/** A month as calendar weeks, Sunday first (as Japanese calendars): each cell a day (YYYY-MM-DD), null before the 1st and after the last day. */
export function calendarWeeks(month: string): (string | null)[][] {
  const days = monthDays(month);
  const lead = new Date(`${days[0]}T00:00:00Z`).getUTCDay();
  const cells = [...Array<null>(lead).fill(null), ...days];
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push([...cells.slice(i, i + 7), ...Array<null>(7).fill(null)].slice(0, 7));
  return weeks;
}

/** Every month (YYYY-MM) from `first` to `last`, newest first: the report's month choices. */
export function monthsBetween(first: string, last: string): string[] {
  const out: string[] = [];
  for (let [y, m] = last.split("-").map(Number) as [number, number]; `${y}-${String(m).padStart(2, "0")}` >= first; m === 1 ? ((y -= 1), (m = 12)) : (m -= 1)) out.push(`${y}-${String(m).padStart(2, "0")}`);
  return out;
}

/** The year of the earliest month given, or `year` when there is none earlier. */
export function firstYearOf(months: string[], year: number): number {
  return months.reduce((a, m) => Math.min(a, Number(m.slice(0, 4))), year);
}

export interface PivotRow {
  id: string;
  name: string;
  cells: number[];
  total: number;
}

/** Rows per item with one cell per column, most first; `columnOf` returns -1 for a month outside the table. */
export function pivot(rows: { id: string; name: string | null; month: string; n: number }[], columns: number, columnOf: (month: string) => number, unnamed: string): { rows: PivotRow[]; totals: number[]; total: number } {
  const byId = new Map<string, PivotRow>();
  const totals = Array<number>(columns).fill(0);
  for (const r of rows) {
    const c = columnOf(r.month);
    if (c < 0 || c >= columns) continue;
    const row = byId.get(r.id) ?? { id: r.id, name: r.name || unnamed, cells: Array<number>(columns).fill(0), total: 0 };
    row.cells[c]! += r.n;
    row.total += r.n;
    totals[c]! += r.n;
    byId.set(r.id, row);
  }
  const sorted = [...byId.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "ja"));
  return { rows: sorted, totals, total: totals.reduce((a, b) => a + b, 0) };
}

/** Every day of a month (YYYY-MM-DD). */
export function monthDays(month: string): string[] {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

/**
 * Per-day counts by category as stacked series: the `keep` biggest categories, the rest merged into `rest`, every day of the
 * month present. Categories come back biggest first, with their total for the pie.
 */
export function stackByDay(rows: { day: string; key: string; views: number }[], days: string[], keep: number, rest: string): { keys: { key: string; total: number }[]; byDay: { day: string; values: number[] }[] } {
  const totals = new Map<string, number>();
  for (const r of rows) totals.set(r.key, (totals.get(r.key) ?? 0) + r.views);
  const ranked = [...totals].sort((a, b) => b[1] - a[1]);
  const kept = ranked.slice(0, ranked.length > keep ? keep - 1 : keep).map(([k]) => k);
  const restTotal = ranked.filter(([k]) => !kept.includes(k)).reduce((a, [, n]) => a + n, 0);
  const keys = [...kept.map((k) => ({ key: k, total: totals.get(k)! })), ...(restTotal > 0 ? [{ key: rest, total: restTotal }] : [])];
  const index = new Map(keys.map((k, i) => [k.key, i]));
  const byDay = days.map((day) => ({ day, values: Array<number>(keys.length).fill(0) }));
  const dayIndex = new Map(days.map((d, i) => [d, i]));
  for (const r of rows) {
    const d = dayIndex.get(r.day);
    if (d === undefined) continue;
    byDay[d]!.values[index.get(r.key) ?? index.get(rest)!]! += r.views;
  }
  return { keys, byDay };
}

/** A share with one decimal, as the sample report shows it (0.4%). */
export const percent = (n: number, total: number) => (total > 0 ? `${((n / total) * 100).toFixed(1)}%` : "0.0%");
