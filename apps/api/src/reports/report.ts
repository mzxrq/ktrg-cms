import { Elysia, t } from "elysia";
import { fail } from "../auth/http";
import { routeKit, type KitServices, type RouteOptions } from "../auth/route-kit";
import { siteToday } from "../lib/site";
import { createMemoryVisitStore, MAX_RANGE_DAYS, MIN_CITY_VIEWS, type VisitStore } from "../visits/visits";
import { Ga4Error, type Ga4Client, type Ga4Request, type Ga4Rows } from "./ga4";

// The monthly report for the manager (admin only), laid out like the sample PDF the organisation gave us. Each source does
// what it does well (the user, 2026-12-16): page views per day, by region and per place from the visits we count ourselves
// (visit_counts: every visitor, the same numbers as アクセス解析); devices, browsers, OS and new or returning visitors from
// GA4 (only visitors who agreed to analytics); registered users and stamps per place from our own database. One source per
// number, every month, so no month looks like a drop because the source changed. Everything is a count: no account, email
// or position appears in it.

export const MONTH_PATTERN = "^\\d{4}-(0[1-9]|1[0-2])$";

export interface ReportStore {
  /** Participants per age band (null: not answered). */
  ages(): Promise<{ key: string | null; users: number }[]>;
  genders(): Promise<{ key: string | null; users: number }[]>;
  /** Participants who registered, per month (YYYY-MM, Japan time). */
  signupsByMonth(): Promise<{ month: string; users: number }[]>;
  /** Stamps not revoked, per place and month (Japan time), with the place's Japanese and English names. */
  stampsBySpotMonth(): Promise<({ spotId: string; month: string; stamps: number } & PlaceNames)[]>;
  /** Stamps not revoked per published rally and month (Japan time): a rally of places by its places, a rally of courses by its courses' places. */
  rallyStampsByMonth(): Promise<RallyCount[]>;
  /** Visitors who finished each published rally, per month (Japan time). */
  rallyFinishesByMonth(): Promise<RallyCount[]>;
  /** Every place's names, to name the page views counted by address. */
  spotNames(): Promise<({ id: string } & PlaceNames)[]>;
  /** Our own counted views of place pages (/spots/…) per month (YYYY-MM) and page, for days `from` to `to`. */
  placePageViews(from: string, to: string): Promise<{ month: string; path: string; views: number }[]>;
}

/** A place's name in Japanese and English (null: not written; the page falls back to Japanese). */
export interface PlaceNames {
  name: string | null;
  nameEn: string | null;
}

/** One rally's count in one month, with its Japanese name (null: not written). */
export interface RallyCount {
  rallyId: string;
  kind: "places" | "course";
  name: string | null;
  month: string;
  n: number;
}

export interface Ga4Part {
  /** New and returning users per day of the month. */
  visitors: { day: string; new: number; returning: number }[];
  /** Page views per day and device (desktop, mobile, tablet). */
  devices: { day: string; key: string; views: number }[];
  browsers: { day: string; key: string; views: number }[];
  os: { key: string; users: number }[];
  /** New and returning users per month, January to the report's month. */
  usersByMonth: { month: string; new: number; returning: number }[];
}

/** Views of one place's page in one month. */
export type PlaceViews = { spotId: string; month: string; views: number } & PlaceNames;

/** Our own counts (visit_counts) for the report's month. */
export interface OwnPart {
  /** Views per day, up to today in this month. */
  daily: { day: string; views: number }[];
  /** Views per country, region and city in the report's month, most first; cities under MIN_CITY_VIEWS only in `hiddenCityViews`. */
  regions: { country: string; region: string; city: string; views: number }[];
  hiddenCityViews: number;
  minCityViews: number;
}

export interface MonthlyReport {
  month: string;
  /** The day the report was made (Japan time). */
  madeOn: string;
  ga4: ({ status: "ok" } & Ga4Part) | { status: "off" | "error" };
  own: OwnPart;
  /** Our views of each place's page per month, January to the report's month. */
  placeViews: PlaceViews[];
  ages: { key: string | null; users: number }[];
  genders: { key: string | null; users: number }[];
  /** Every month up to and including the report's. */
  signups: { month: string; users: number }[];
  stamps: ({ spotId: string; month: string; stamps: number } & PlaceNames)[];
  /** Per rally and month: stamps in it and visitors who finished it, up to the report's month. */
  rallies: { stamps: RallyCount[]; finished: RallyCount[] };
}

const lastDay = (month: string) => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
};
const gaDay = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
const gaMonth = (m: string) => `${m.slice(0, 4)}-${m.slice(4, 6)}`;
const num = (v: string | undefined) => Number(v) || 0;
const SPOT_PATH = /^\/spots\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#]|$)/i;

/** The GA4 questions for a month, in the order `fromGa4` reads the answers. */
export function ga4Requests(month: string, today = "9999-12-31"): Ga4Request[] {
  // This month so far: up to today, so days still to come are not asked for (or drawn as none).
  const end = lastDay(month) < today ? lastDay(month) : today;
  const monthRange = { startDate: `${month}-01`, endDate: end };
  const yearRange = { startDate: `${month.slice(0, 4)}-01-01`, endDate: end };
  return [
    { ...monthRange, dimensions: ["date", "newVsReturning"], metrics: ["activeUsers"] },
    { ...monthRange, dimensions: ["date", "deviceCategory"], metrics: ["screenPageViews"] },
    { ...monthRange, dimensions: ["date", "browser"], metrics: ["screenPageViews"] },
    { ...monthRange, dimensions: ["operatingSystem"], metrics: ["activeUsers"] },
    { ...yearRange, dimensions: ["yearMonth", "newVsReturning"], metrics: ["activeUsers"] },
  ];
}

/** GA4's rows as the report's parts. */
export function fromGa4(rows: Ga4Rows[]): Ga4Part {
  const [visitorRows = [], deviceRows = [], browserRows = [], osRows = [], monthRows = []] = rows;
  const split = <K extends string>(list: Ga4Rows, keyOf: (v: string) => K) => {
    const out = new Map<K, { new: number; returning: number }>();
    for (const [k = "", kind, n] of list) {
      const row = out.get(keyOf(k)) ?? { new: 0, returning: 0 };
      if (kind === "new") row.new += num(n);
      else if (kind === "returning") row.returning += num(n);
      out.set(keyOf(k), row);
    }
    return out;
  };
  const byDay = (list: Ga4Rows) => list.map(([d = "", key = "", n]) => ({ day: gaDay(d), key, views: num(n) })).sort((a, b) => a.day.localeCompare(b.day));
  return {
    visitors: [...split(visitorRows, gaDay)].map(([day, v]) => ({ day, ...v })).sort((a, b) => a.day.localeCompare(b.day)),
    devices: byDay(deviceRows),
    browsers: byDay(browserRows),
    os: osRows.map(([key = "", n]) => ({ key, users: num(n) })).sort((a, b) => b.users - a.users),
    usersByMonth: [...split(monthRows, gaMonth)].map(([month, v]) => ({ month, ...v })).sort((a, b) => a.month.localeCompare(b.month)),
  };
}

/** GA4 for a range of days, as totals (no day): who came back, and on what. */
export interface RangeGa4 {
  newUsers: number;
  returningUsers: number;
  devices: { key: string; n: number }[];
  browsers: { key: string; n: number }[];
  os: { key: string; n: number }[];
}

export interface RangeDetail {
  from: string;
  to: string;
  ga4: ({ status: "ok" } & RangeGa4) | { status: "off" | "error" };
  /** Our own views of each place's page in the range, most first. */
  places: Omit<PlaceViews, "month">[];
}

/** The GA4 questions for a range, in the order `fromGa4Range` reads the answers. */
export function ga4RangeRequests(from: string, to: string): Ga4Request[] {
  const range = { startDate: from, endDate: to };
  return [
    { ...range, dimensions: ["newVsReturning"], metrics: ["activeUsers"] },
    { ...range, dimensions: ["deviceCategory"], metrics: ["screenPageViews"] },
    { ...range, dimensions: ["browser"], metrics: ["screenPageViews"] },
    { ...range, dimensions: ["operatingSystem"], metrics: ["activeUsers"] },
  ];
}

export function fromGa4Range(rows: Ga4Rows[]): RangeGa4 {
  const [whoRows = [], deviceRows = [], browserRows = [], osRows = []] = rows;
  const counts = (list: Ga4Rows) => list.map(([key = "", n]) => ({ key, n: num(n) })).sort((a, b) => b.n - a.n);
  const who = (kind: string) => whoRows.filter(([k]) => k === kind).reduce((a, [, n]) => a + num(n), 0);
  return { newUsers: who("new"), returningUsers: who("returning"), devices: counts(deviceRows), browsers: counts(browserRows), os: counts(osRows) };
}

/** Page views by address as views per place; an address that is not a place (or a place since deleted) is left out. */
export function placeViews(rows: { month: string; path: string; views: number }[], names: Map<string, PlaceNames>): PlaceViews[] {
  const views = new Map<string, PlaceViews>();
  for (const { month, path, views: n } of rows) {
    const id = SPOT_PATH.exec(path)?.[1]?.toLowerCase();
    if (!id || !names.has(id)) continue;
    const row = views.get(`${id} ${month}`) ?? { spotId: id, ...names.get(id)!, month, views: 0 };
    row.views += n;
    views.set(`${id} ${month}`, row);
  }
  return [...views.values()];
}

export type ReportService = ReturnType<typeof createReportService>;

export function createReportService(deps: { store: ReportStore; ga4?: Ga4Client; visits?: VisitStore; now?: () => Date; log?: (line: string) => void }) {
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? console.error;
  /** GA4's answer read by `parse`, or why there is none. */
  async function askGa4<T>(requests: Ga4Request[], parse: (rows: Ga4Rows[]) => T): Promise<({ status: "ok" } & T) | { status: "off" | "error" }> {
    if (!deps.ga4) return { status: "off" };
    try {
      return { status: "ok", ...parse(await deps.ga4.run(requests)) };
    } catch (e) {
      // The step and status only: Google's answer can echo the request.
      log(`[report] GA4 not read: ${e instanceof Ga4Error ? `${e.step} ${e.status}` : e instanceof Error ? e.name : "unknown"}`);
      return { status: "error" };
    }
  }

  return {
    /**
     * アクセス解析's share of the report for any range of days: GA4's new and returning users, devices, browsers and OS, and
     * our own views of each place's page, most first.
     */
    async range(from: string, to: string): Promise<RangeDetail> {
      const [ga4, spotNames, pages] = await Promise.all([askGa4(ga4RangeRequests(from, to), fromGa4Range), deps.store.spotNames(), deps.store.placePageViews(from, to)]);
      const byPlace = new Map<string, Omit<PlaceViews, "month">>();
      for (const p of placeViews(pages, new Map(spotNames.map(({ id, ...n }) => [id, n])))) {
        const row = byPlace.get(p.spotId) ?? { spotId: p.spotId, name: p.name, nameEn: p.nameEn, views: 0 };
        row.views += p.views;
        byPlace.set(p.spotId, row);
      }
      return { from, to, ga4, places: [...byPlace.values()].sort((a, b) => b.views - a.views) };
    },

    /** Without a month: this month so far (Japan time); `madeOn` tells the page how far it goes. */
    async monthly(asked?: string): Promise<MonthlyReport> {
      const today = siteToday(now());
      const month = asked ?? today.slice(0, 7);
      const visits = deps.visits ?? createMemoryVisitStore();
      // This month so far: up to today (the days still to come have nothing to count).
      const end = lastDay(month) < today ? lastDay(month) : today;
      const ga4 = () => askGa4(ga4Requests(month, today), fromGa4);
      // At most three database queries at a time (the pool note in dashboard.ts); GA4 is not the database.
      const [g, ages, genders, signups] = await Promise.all([ga4(), deps.store.ages(), deps.store.genders(), deps.store.signupsByMonth()]);
      const [stamps, spotNames, pages] = await Promise.all([deps.store.stampsBySpotMonth(), deps.store.spotNames(), deps.store.placePageViews(`${month.slice(0, 4)}-01-01`, end)]);
      const [rallyStamps, finished] = await Promise.all([deps.store.rallyStampsByMonth(), deps.store.rallyFinishesByMonth()]);
      // One after another: summary() itself runs up to three queries at once.
      const daily = await visits.daily(`${month}-01`, end);
      const summary = await visits.summary(`${month}-01`, end, null);
      return {
        month,
        madeOn: today,
        ga4: g,
        own: { daily, regions: summary.byCity, hiddenCityViews: summary.hiddenCityViews, minCityViews: MIN_CITY_VIEWS },
        placeViews: placeViews(pages, new Map(spotNames.map(({ id, ...n }) => [id, n]))),
        ages,
        genders,
        signups: signups.filter((s) => s.month <= month).sort((a, b) => a.month.localeCompare(b.month)),
        stamps: stamps.filter((s) => s.month <= month),
        rallies: { stamps: rallyStamps.filter((r) => r.month <= month), finished: finished.filter((r) => r.month <= month) },
      };
    },
  };
}

/** For tests and the acceptance app: fixed answers. */
export function createMemoryReportStore(data: Partial<{ [K in keyof ReportStore]: Awaited<ReturnType<ReportStore[K]>> }> = {}): ReportStore {
  return {
    ages: async () => data.ages ?? [],
    genders: async () => data.genders ?? [],
    signupsByMonth: async () => data.signupsByMonth ?? [],
    stampsBySpotMonth: async () => data.stampsBySpotMonth ?? [],
    rallyStampsByMonth: async () => data.rallyStampsByMonth ?? [],
    rallyFinishesByMonth: async () => data.rallyFinishesByMonth ?? [],
    spotNames: async () => data.spotNames ?? [],
    placePageViews: async (from, to) => (data.placePageViews ?? []).filter((r) => r.month >= from.slice(0, 7) && r.month <= to.slice(0, 7)),
  };
}

export interface ReportServices extends KitServices {
  report: ReportService;
}

export function reportRoutes(getServices: () => ReportServices, opts: RouteOptions) {
  const { plugins } = routeKit(getServices, opts);
  return new Elysia({ prefix: "/admin/report", detail: { tags: ["Report"] } })
    .use(plugins)
    .get("/", async ({ query }) => ({ ok: true as const, ...(await getServices().report.monthly(query.month)) }), {
      auth: "report.read",
      // Each look asks Google for five reports: kept to a person's fair share.
      rateLimit: { adminWriteUser: "user.id" },
      query: t.Object({ month: t.Optional(t.String({ pattern: MONTH_PATTERN })) }),
      detail: { summary: "The monthly report: our own views per day, region and place; GA4 visitors, devices, browsers and OS; registered users, stamps per place and stamps and finishes per rally" },
    })
    // アクセス解析's simpler share of the report, for the days it shows. Counts only, so whoever may read visits may read it.
    .get(
      "/range",
      async ({ query, set }) => {
        // Optional in the schema so that no login is told 401 first, as on every route; both are needed here.
        if (!query.from || !query.to) return fail(set, 422, "validation_failed");
        const days = (Date.parse(`${query.to}T00:00:00Z`) - Date.parse(`${query.from}T00:00:00Z`)) / 86_400_000;
        if (!(days >= 0) || days > MAX_RANGE_DAYS) return fail(set, 422, "validation_failed");
        return { ok: true as const, ...(await getServices().report.range(query.from, query.to)) };
      },
      {
        auth: "visit.read",
        rateLimit: { adminWriteUser: "user.id" },
        query: t.Object({ from: t.Optional(t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" })), to: t.Optional(t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" })) }),
        detail: { summary: "For a range of days: GA4 new and returning users, devices, browsers and OS, and our own views per place" },
      },
    );
}
