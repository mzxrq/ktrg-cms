import { SITE, siteToday } from "../lib/site";
import type { Mailer } from "../lib/mailer";
import type { VisitEvent, VisitService } from "../visits/visits";
import { toCsv } from "./csv";

// The analytics report: monthly numbers for the admin page, the raw CSV export, the optional monthly email and the
// 2-year cleanup of raw rows. Months and days are Japan time.

export interface Count {
  value: string;
  n: number;
}
/** What is counted from raw rows, and what survives their deletion. `visitor` counts visits (first pages) only. */
export type EventDimension = "visitor" | "device" | "os" | "browser";
export interface UserCounts {
  ageRanges: Count[];
  genders: Count[];
  signupYears: Count[];
  foundVia: Count[];
}
export interface EmailSettings {
  enabled: boolean;
  recipients: string[];
}
export type StoredEmailSettings = EmailSettings & { enabledAt: string | null };
export type EventCursor = { at: Date; id: string };

export interface ReportStore {
  /** Raw rows with from <= at < to, oldest first, after the cursor. */
  events(from: Date, to: Date, after: EventCursor | null, limit: number): Promise<(VisitEvent & { id: string })[]>;
  /** Counts per month and value, months inclusive: raw rows and the saved totals of deleted rows together. */
  eventCounts(fromMonth: string, toMonth: string): Promise<{ month: string; dimension: EventDimension; value: string; n: number }[]>;
  pageCounts(fromMonth: string, toMonth: string): Promise<{ month: string; path: string; views: number }[]>;
  names(): Promise<{ routes: Map<string, string>; spots: Map<string, string> }>;
  userCounts(): Promise<UserCounts>;
  /** Accounts that existed at `to`, accounts made and stamps collected between `from` and `to`. */
  totalsBetween(from: Date, to: Date): Promise<{ users: number; newUsers: number; stamps: number }>;
  emailSettings(): Promise<StoredEmailSettings | null>;
  saveEmailSettings(value: StoredEmailSettings): Promise<void>;
  /** True for exactly one caller per month, however many ask at once. */
  claimMonth(month: string): Promise<boolean>;
  releaseMonth(month: string): Promise<void>;
  /** Moves raw rows older than `before` into monthly totals, in one step. Returns how many rows were moved. */
  rollUp(before: Date): Promise<number>;
}

export interface MonthlyReport {
  month: string;
  /** The 12 months the charts cover, oldest first, ending with `month`. */
  months: string[];
  summary: { users: number; visits: { now: number; before: number }; newUsers: { now: number; before: number }; stamps: { now: number; before: number } };
  visitorsByMonth: { month: string; new: number; repeat: number }[];
  devices: Count[];
  os: Count[];
  browsers: Count[];
  regions: { country: string; region: string; views: number }[];
  countries: { country: string; views: number }[];
  cities: { country: string; region: string; city: string; views: number }[];
  pages: PageSeries[];
  courses: PageSeries[];
  spots: PageSeries[];
  ageRanges: Count[];
  genders: Count[];
  signupYears: Count[];
  foundVia: Count[];
}
export interface PageSeries {
  name: string;
  views: number;
  byMonth: number[];
}

/** Groups smaller than this are not named: with few people, "90s" can be one person. */
const MIN_GROUP = 5;

export function addMonths(month: string, n: number): string {
  const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
// shortcut: fixed +09:00 as in dashboard.ts (Japan has no summer time); needs a real offset lookup for a zone with DST.
const dayStart = (day: string) => new Date(`${day}T00:00:00+09:00`);
const monthStart = (month: string) => dayStart(`${month}-01`);
const lastDay = (month: string) => new Date(Date.parse(`${addMonths(month, 1)}-01T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** Raw rows from before this moment are due to become totals: the start of the month 24 months ago. */
export const rollUpBefore = (now: Date) => monthStart(addMonths(siteToday(now).slice(0, 7), -24));

const hideSmall = (rows: Count[]): Count[] => {
  const small = rows.filter((r) => r.n < MIN_GROUP).reduce((n, r) => n + r.n, 0);
  return [...rows.filter((r) => r.n >= MIN_GROUP), ...(small > 0 ? [{ value: "small_groups", n: small }] : [])];
};

const timeText = new Intl.DateTimeFormat("sv-SE", { timeZone: SITE.timeZone, dateStyle: "short", timeStyle: "medium" });
const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ENTITIES[c]!);

export type SendOutcome = "off" | "not_due" | "already_sent" | "sent";
export type ReportService = ReturnType<typeof createReportService>;

export function createReportService(deps: { store: ReportStore; visits: VisitService; mailer: Mailer; appOrigin: string; now?: () => Date }) {
  const { store } = deps;
  const now = deps.now ?? (() => new Date());

  async function monthlyReport(month: string): Promise<MonthlyReport> {
    const months = Array.from({ length: 12 }, (_, i) => addMonths(month, i - 11));
    const before = addMonths(month, -1);
    // One after another: the pool holds 5 connections (see dashboard.ts).
    const counts = await store.eventCounts(months[0]!, month);
    const pageRows = await store.pageCounts(months[0]!, month);
    const names = await store.names();
    const users = await store.userCounts();
    const totals = await store.totalsBetween(monthStart(month), monthStart(addMonths(month, 1)));
    const totalsBefore = await store.totalsBetween(monthStart(before), monthStart(month));
    const place = await deps.visits.summary(`${month}-01`, lastDay(month), null);
    const visitsBefore = (await deps.visits.daily(`${before}-01`, lastDay(before))).reduce((n, d) => n + d.views, 0);

    const of = (dimension: EventDimension) =>
      counts.filter((c) => c.month === month && c.dimension === dimension).map(({ value, n }) => ({ value, n })).sort((a, b) => b.n - a.n || a.value.localeCompare(b.value));
    const visitor = (m: string, value: string) => counts.find((c) => c.month === m && c.dimension === "visitor" && c.value === value)?.n ?? 0;

    const series = new Map<string, PageSeries>();
    for (const row of pageRows) {
      const s = series.get(row.path) ?? { name: row.path, views: 0, byMonth: months.map(() => 0) };
      s.byMonth[months.indexOf(row.month)]! += row.views;
      if (row.month === month) s.views += row.views;
      series.set(row.path, s);
    }
    const all = [...series.values()].sort((a, b) => b.views - a.views);
    const under = (prefix: string, known: Map<string, string>) =>
      all
        .filter((s) => s.name.startsWith(prefix) && !s.name.slice(prefix.length).includes("/"))
        .slice(0, 10)
        .map((s) => ({ ...s, name: known.get(s.name.slice(prefix.length)) ?? s.name }));

    return {
      month,
      months,
      summary: {
        users: totals.users,
        visits: { now: place.total, before: visitsBefore },
        newUsers: { now: totals.newUsers, before: totalsBefore.newUsers },
        stamps: { now: totals.stamps, before: totalsBefore.stamps },
      },
      visitorsByMonth: months.map((m) => ({ month: m, new: visitor(m, "new"), repeat: visitor(m, "repeat") })),
      devices: of("device"),
      os: of("os"),
      browsers: of("browser"),
      regions: place.byRegion.slice(0, 10),
      countries: place.byCountry.slice(0, 10),
      cities: place.byCity.slice(0, 10),
      pages: all.slice(0, 10),
      courses: under("/routes/", names.routes),
      spots: under("/spots/", names.spots),
      ageRanges: hideSmall(users.ageRanges),
      genders: hideSmall(users.genders),
      signupYears: users.signupYears,
      foundVia: users.foundVia,
    };
  }

  function message(to: string, r: MonthlyReport) {
    const title = `${SITE.name.ja} 月次レポート ${Number(r.month.slice(0, 4))}年${Number(r.month.slice(5))}月`;
    const num = (n: number) => n.toLocaleString("ja-JP");
    const vs = (x: { now: number; before: number }) => `${num(x.now)}（前月 ${num(x.before)}）`;
    const list = (rows: { name: string; n: number }[]) => (rows.length ? rows.slice(0, 5).map((x) => `${x.name}：${num(x.n)}`) : ["記録なし"]);
    const sections: [string, string[]][] = [
      ["まとめ", [`登録者：${num(r.summary.users)}`, `新しい登録者：${vs(r.summary.newUsers)}`, `閲覧数：${vs(r.summary.visits)}`, `スタンプ：${vs(r.summary.stamps)}`]],
      ["よく見られたコース", list(r.courses.filter((c) => c.views > 0).map((c) => ({ name: c.name, n: c.views })))],
      ["よく見られた場所", list(r.spots.filter((c) => c.views > 0).map((c) => ({ name: c.name, n: c.views })))],
      ["よく見られたページ", list(r.pages.filter((c) => c.views > 0).map((c) => ({ name: c.name, n: c.views })))],
      ["端末", list(r.devices.map((c) => ({ name: c.value, n: c.n })))],
      ["ブラウザ", list(r.browsers.map((c) => ({ name: c.value, n: c.n })))],
    ];
    const link = `${deps.appOrigin}/admin/report?month=${r.month}`;
    return {
      to,
      subject: title,
      text: `${title}\n\n${sections.map(([h, lines]) => `■ ${h}\n${lines.join("\n")}`).join("\n\n")}\n\nグラフ（管理者用）：${link}\n`,
      html: `<h1>${escapeHtml(title)}</h1>${sections.map(([h, lines]) => `<h2>${escapeHtml(h)}</h2><ul>${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>`).join("")}<p><a href="${escapeHtml(link)}">グラフを見る（管理者用）</a></p>`,
    };
  }

  return {
    monthlyReport,
    thisMonth: () => siteToday(now()).slice(0, 7),

    /** The raw rows of the days from..to (both included) as CSV, produced page by page. */
    async *exportCsv(from: string, to: string): AsyncGenerator<string> {
      yield toCsv([["time", "page", "visitor", "first_page", "device", "os", "browser", "country", "prefecture", "city"]]);
      const end = new Date(dayStart(to).getTime() + 86_400_000);
      let after: EventCursor | null = null;
      for (;;) {
        const rows: (VisitEvent & { id: string })[] = await store.events(dayStart(from), end, after, 5000);
        if (rows.length === 0) return;
        yield toCsv(rows.map((e) => [timeText.format(e.at), e.path, e.visitor, e.entry ? "yes" : "no", e.device, e.os, e.browser, e.country, e.region, e.city]), false);
        const last = rows[rows.length - 1]!;
        after = { at: last.at, id: last.id };
      }
    },

    async emailSettings(): Promise<EmailSettings> {
      const s = await store.emailSettings();
      return { enabled: s?.enabled ?? false, recipients: s?.recipients ?? [] };
    },
    /** False when it would be on with nobody to send to. */
    async saveEmailSettings(next: EmailSettings): Promise<boolean> {
      if (next.enabled && next.recipients.length === 0) return false;
      const old = await store.emailSettings();
      const enabledAt = !next.enabled ? null : old?.enabled ? old.enabledAt : now().toISOString();
      await store.saveEmailSettings({ ...next, enabledAt });
      return true;
    },

    async sendTest(to: string): Promise<void> {
      await deps.mailer.send(message(to, await monthlyReport(addMonths(siteToday(now()).slice(0, 7), -1))));
    },

    /** Sends last month's report if it is switched on, was on before that month ended, and has not been sent. Safe to call daily. */
    async sendDue(): Promise<SendOutcome> {
      const s = await store.emailSettings();
      if (!s?.enabled || s.recipients.length === 0) return "off";
      const current = siteToday(now()).slice(0, 7);
      if (s.enabledAt && new Date(s.enabledAt) >= monthStart(current)) return "not_due";
      const month = addMonths(current, -1);
      if (!(await store.claimMonth(month))) return "already_sent";
      try {
        await deps.mailer.send(message(s.recipients.join(", "), await monthlyReport(month)));
      } catch (e) {
        await store.releaseMonth(month);
        throw e;
      }
      return "sent";
    },

    rollUp: () => store.rollUp(rollUpBefore(now())),
  };
}
