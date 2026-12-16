import { Elysia, t } from "elysia";
import { routeKit, type KitServices, type RouteOptions } from "../auth/route-kit";
import { siteToday } from "../lib/site";
import { Ga4Error, type Ga4Client, type Ga4Request, type Ga4Rows } from "./ga4";

// The monthly report for the manager (admin only), laid out like the sample PDF the organisation gave us: visitors, devices,
// browsers, regions and OS from GA4 (only visitors who agreed to analytics), and registered users and stamps per place from
// our own database. Everything is a count: no account, email or position appears in it.

export const MONTH_PATTERN = "^\\d{4}-(0[1-9]|1[0-2])$";

export interface ReportStore {
  /** Participants per age band (null: not answered). */
  ages(): Promise<{ key: string | null; users: number }[]>;
  genders(): Promise<{ key: string | null; users: number }[]>;
  /** Participants who registered, per month (YYYY-MM, Japan time). */
  signupsByMonth(): Promise<{ month: string; users: number }[]>;
  /** Stamps not revoked, per place and month (Japan time), with the place's Japanese name. */
  stampsBySpotMonth(): Promise<{ spotId: string; name: string | null; month: string; stamps: number }[]>;
  /** Every place's Japanese name, to name the page views GA4 counts by address. */
  spotNames(): Promise<{ id: string; name: string | null }[]>;
}

export interface Ga4Part {
  /** New and returning users per day of the month. */
  visitors: { day: string; new: number; returning: number }[];
  /** Page views per day and device (desktop, mobile, tablet). */
  devices: { day: string; key: string; views: number }[];
  browsers: { day: string; key: string; views: number }[];
  /** Users per country, region and city in the month, most first. */
  regions: { country: string; region: string; city: string; users: number }[];
  os: { key: string; users: number }[];
  /** New and returning users per month, January to the report's month. */
  usersByMonth: { month: string; new: number; returning: number }[];
  /** Views of each place's page per month, January to the report's month. */
  placeViews: { spotId: string; name: string | null; month: string; views: number }[];
}

export interface MonthlyReport {
  month: string;
  /** The day the report was made (Japan time). */
  madeOn: string;
  ga4: ({ status: "ok" } & Ga4Part) | { status: "off" | "error" };
  ages: { key: string | null; users: number }[];
  genders: { key: string | null; users: number }[];
  /** Every month up to and including the report's. */
  signups: { month: string; users: number }[];
  stamps: { spotId: string; name: string | null; month: string; stamps: number }[];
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
export function ga4Requests(month: string): Ga4Request[] {
  const monthRange = { startDate: `${month}-01`, endDate: lastDay(month) };
  const yearRange = { startDate: `${month.slice(0, 4)}-01-01`, endDate: lastDay(month) };
  return [
    { ...monthRange, dimensions: ["date", "newVsReturning"], metrics: ["activeUsers"] },
    { ...monthRange, dimensions: ["date", "deviceCategory"], metrics: ["screenPageViews"] },
    { ...monthRange, dimensions: ["date", "browser"], metrics: ["screenPageViews"] },
    { ...monthRange, dimensions: ["countryId", "region", "city"], metrics: ["activeUsers"] },
    { ...monthRange, dimensions: ["operatingSystem"], metrics: ["activeUsers"] },
    { ...yearRange, dimensions: ["yearMonth", "newVsReturning"], metrics: ["activeUsers"] },
    { ...yearRange, dimensions: ["yearMonth", "pagePath"], metrics: ["screenPageViews"], beginsWith: { dimension: "pagePath", value: "/spots/" } },
  ];
}

/** GA4's rows as the report's parts. A page address that is not a place (or a place since deleted) is left out. */
export function fromGa4(rows: Ga4Rows[], names: Map<string, string | null>): Ga4Part {
  const [visitorRows = [], deviceRows = [], browserRows = [], regionRows = [], osRows = [], monthRows = [], pageRows = []] = rows;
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
  const views = new Map<string, { spotId: string; name: string | null; month: string; views: number }>();
  for (const [m = "", path = "", n] of pageRows) {
    const id = SPOT_PATH.exec(path)?.[1]?.toLowerCase();
    if (!id || !names.has(id)) continue;
    const key = `${id} ${gaMonth(m)}`;
    const row = views.get(key) ?? { spotId: id, name: names.get(id) ?? null, month: gaMonth(m), views: 0 };
    row.views += num(n);
    views.set(key, row);
  }
  return {
    visitors: [...split(visitorRows, gaDay)].map(([day, v]) => ({ day, ...v })).sort((a, b) => a.day.localeCompare(b.day)),
    devices: byDay(deviceRows),
    browsers: byDay(browserRows),
    regions: regionRows.map(([country = "", region = "", city = "", n]) => ({ country, region, city, users: num(n) })).sort((a, b) => b.users - a.users),
    os: osRows.map(([key = "", n]) => ({ key, users: num(n) })).sort((a, b) => b.users - a.users),
    usersByMonth: [...split(monthRows, gaMonth)].map(([month, v]) => ({ month, ...v })).sort((a, b) => a.month.localeCompare(b.month)),
    placeViews: [...views.values()],
  };
}

export type ReportService = ReturnType<typeof createReportService>;

export function createReportService(deps: { store: ReportStore; ga4?: Ga4Client; now?: () => Date; log?: (line: string) => void }) {
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? console.error;
  return {
    /** Without a month: the last full month (Japan time). */
    async monthly(asked?: string): Promise<MonthlyReport> {
      const today = siteToday(now());
      const [y, m] = today.split("-").map(Number) as [number, number];
      const month = asked ?? (m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`);
      const ga4 = async (): Promise<MonthlyReport["ga4"]> => {
        if (!deps.ga4) return { status: "off" };
        try {
          const [rows, names] = await Promise.all([deps.ga4.run(ga4Requests(month)), deps.store.spotNames()]);
          return { status: "ok", ...fromGa4(rows, new Map(names.map((n) => [n.id, n.name]))) };
        } catch (e) {
          // The step and status only: Google's answer can echo the request.
          log(`[report] GA4 not read: ${e instanceof Ga4Error ? `${e.step} ${e.status}` : e instanceof Error ? e.name : "unknown"}`);
          return { status: "error" };
        }
      };
      // At most three database queries at a time (the pool note in dashboard.ts); GA4 is not the database.
      const [g, ages, genders, signups] = await Promise.all([ga4(), deps.store.ages(), deps.store.genders(), deps.store.signupsByMonth()]);
      const stamps = await deps.store.stampsBySpotMonth();
      return {
        month,
        madeOn: today,
        ga4: g,
        ages,
        genders,
        signups: signups.filter((s) => s.month <= month).sort((a, b) => a.month.localeCompare(b.month)),
        stamps: stamps.filter((s) => s.month <= month),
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
    spotNames: async () => data.spotNames ?? [],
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
      // Each look asks Google for seven reports: kept to a person's fair share.
      rateLimit: { adminWriteUser: "user.id" },
      query: t.Object({ month: t.Optional(t.String({ pattern: MONTH_PATTERN })) }),
      detail: { summary: "The monthly report: GA4 visitors, devices, browsers, regions and OS, plus registered users and stamps per place" },
    });
}
