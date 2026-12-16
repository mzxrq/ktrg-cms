import { siteToday } from "../lib/site";
import type { VisitEvent } from "../visits/visits";
import type { EventDimension, ReportStore, StoredEmailSettings, UserCounts } from "./report-service";

type Totals = { users: number; newUsers: number; stamps: number };

/** In-memory twin of the Drizzle store, for tests and the dev page. Tests fill the public fields. */
export function createMemoryReportStore() {
  const events: VisitEvent[] = [];
  const pages: { month: string; path: string; views: number }[] = [];
  const monthly: { month: string; dimension: EventDimension; value: string; n: number }[] = [];
  const routeNames = new Map<string, string>();
  const spotNames = new Map<string, string>();
  const users: UserCounts = { ageRanges: [], genders: [], signupYears: [], foundVia: [] };
  /** Keyed by the month that starts at `from`. */
  const totals = new Map<string, Totals>();
  const claimed = new Set<string>();
  let settings: StoredEmailSettings | null = null;
  const monthOf = (at: Date) => siteToday(at).slice(0, 7);

  const count = (rows: VisitEvent[]) => {
    const out: typeof monthly = [];
    const add = (month: string, dimension: EventDimension, value: string) => {
      const row = out.find((r) => r.month === month && r.dimension === dimension && r.value === value);
      if (row) row.n++;
      else out.push({ month, dimension, value, n: 1 });
    };
    for (const e of rows) {
      const m = monthOf(e.at);
      add(m, "device", e.device);
      add(m, "os", e.os);
      add(m, "browser", e.browser);
      if (e.entry && e.visitor !== "") add(m, "visitor", e.visitor);
    }
    return out;
  };

  const store: ReportStore = {
    async events(from, to, after, limit) {
      return events
        .map((e, i) => ({ ...e, id: String(i).padStart(9, "0") }))
        .filter((e) => e.at >= from && e.at < to && (!after || e.at > after.at || (e.at.getTime() === after.at.getTime() && e.id > after.id)))
        .sort((a, b) => a.at.getTime() - b.at.getTime() || a.id.localeCompare(b.id))
        .slice(0, limit);
    },
    async eventCounts(fromMonth, toMonth) {
      const all = new Map<string, (typeof monthly)[number]>();
      for (const r of [...monthly, ...count(events)]) {
        if (r.month < fromMonth || r.month > toMonth) continue;
        const key = JSON.stringify([r.month, r.dimension, r.value]);
        all.set(key, { ...r, n: r.n + (all.get(key)?.n ?? 0) });
      }
      return [...all.values()];
    },
    pageCounts: async (fromMonth, toMonth) => pages.filter((p) => p.month >= fromMonth && p.month <= toMonth),
    names: async () => ({ routes: routeNames, spots: spotNames }),
    userCounts: async () => users,
    totalsBetween: async (from) => totals.get(monthOf(from)) ?? { users: 0, newUsers: 0, stamps: 0 },
    emailSettings: async () => settings,
    async saveEmailSettings(value) {
      settings = value;
    },
    async claimMonth(month) {
      if (claimed.has(month)) return false;
      claimed.add(month);
      return true;
    },
    async releaseMonth(month) {
      claimed.delete(month);
    },
    async rollUp(before) {
      const old = events.filter((e) => e.at < before);
      monthly.push(...count(old));
      events.splice(0, events.length, ...events.filter((e) => e.at >= before));
      return old.length;
    },
  };
  return { store, events, pages, routeNames, spotNames, users, totals };
}
