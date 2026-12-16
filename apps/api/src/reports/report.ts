import { Elysia, t } from "elysia";
import { routeKit, type KitServices, type RouteOptions } from "../auth/route-kit";
import { siteToday } from "../lib/site";
import { MIN_CITY_VIEWS, type VisitStore } from "../visits/visits";
import { Ga4Error, type Ga4Client, type Ga4Request, type Ga4Rows } from "./ga4";

// The monthly report for the manager (admin only), laid out like the sample PDF the organisation gave us: visitors, devices,
// browsers, regions and OS from GA4 (only visitors who agreed to analytics), and registered users and stamps per place from
// our own database. For a month GA4 has nothing for (GA4 off, or before it was set up), the visits we count ourselves
// (visit_counts: every visitor, not only those who agreed) stand in where they can: views per day, region and place page.
// Everything is a count: no account, email or position appears in it.

export const MONTH_PATTERN = "^\\d{4}-(0[1-9]|1[0-2])$";

export interface ReportStore {
  /** Participants per age band (null: not answered). */
  ages(): Promise<{ key: string | null; users: number }[]>;
  genders(): Promise<{ key: string | null; users: number }[]>;
  /** Participants who registered, per month (YYYY-MM, Japan time). */
  signupsByMonth(): Promise<{ month: string; users: number }[]>;
  /** Stamps not revoked, per place and month (Japan time), with the place's Japanese and English names. */
  stampsBySpotMonth(): Promise<({ spotId: string; month: string; stamps: number } & PlaceNames)[]>;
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
  placeViews: ({ spotId: string; month: string; views: number } & PlaceNames)[];
}

/** Our own counts (visit_counts), for the months of the report's year that GA4 has nothing for. */
export interface OwnPart {
  /** January to the report's month: the months GA4 has no data for. */
  months: string[];
  /** Views per day of the report's month; empty when GA4 has the month. */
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
  /** Null when GA4 failed (the report says so rather than swap sources) or nothing counts visits. */
  own: OwnPart | null;
  /** Views of each place's page per month, January to the report's month: GA4's, and ours for `own.months`. */
  placeViews: Ga4Part["placeViews"];
  ages: { key: string | null; users: number }[];
  genders: { key: string | null; users: number }[];
  /** Every month up to and including the report's. */
  signups: { month: string; users: number }[];
  stamps: ({ spotId: string; month: string; stamps: number } & PlaceNames)[];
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
export function fromGa4(rows: Ga4Rows[], names: Map<string, PlaceNames>): Ga4Part {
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
  return {
    visitors: [...split(visitorRows, gaDay)].map(([day, v]) => ({ day, ...v })).sort((a, b) => a.day.localeCompare(b.day)),
    devices: byDay(deviceRows),
    browsers: byDay(browserRows),
    regions: regionRows.map(([country = "", region = "", city = "", n]) => ({ country, region, city, users: num(n) })).sort((a, b) => b.users - a.users),
    os: osRows.map(([key = "", n]) => ({ key, users: num(n) })).sort((a, b) => b.users - a.users),
    usersByMonth: [...split(monthRows, gaMonth)].map(([month, v]) => ({ month, ...v })).sort((a, b) => a.month.localeCompare(b.month)),
    placeViews: placeViews(pageRows.map(([m = "", path = "", n]) => ({ month: gaMonth(m), path, views: num(n) })), names),
  };
}

/** Page views by address as views per place; an address that is not a place (or a place since deleted) is left out. */
export function placeViews(rows: { month: string; path: string; views: number }[], names: Map<string, PlaceNames>): Ga4Part["placeViews"] {
  const views = new Map<string, Ga4Part["placeViews"][number]>();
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
  return {
    /** Without a month: the last full month (Japan time). */
    async monthly(asked?: string): Promise<MonthlyReport> {
      const today = siteToday(now());
      const [y, m] = today.split("-").map(Number) as [number, number];
      const month = asked ?? (m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`);
      const names = new Map((await deps.store.spotNames()).map(({ id, ...n }) => [id, n]));
      const ga4 = async (): Promise<MonthlyReport["ga4"]> => {
        if (!deps.ga4) return { status: "off" };
        try {
          return { status: "ok", ...fromGa4(await deps.ga4.run(ga4Requests(month)), names) };
        } catch (e) {
          // The step and status only: Google's answer can echo the request.
          log(`[report] GA4 not read: ${e instanceof Ga4Error ? `${e.step} ${e.status}` : e instanceof Error ? e.name : "unknown"}`);
          return { status: "error" };
        }
      };
      // At most three database queries at a time (the pool note in dashboard.ts); GA4 is not the database.
      const [g, ages, genders, signups] = await Promise.all([ga4(), deps.store.ages(), deps.store.genders(), deps.store.signupsByMonth()]);
      const stamps = await deps.store.stampsBySpotMonth();
      const own = g.status === "error" || !deps.visits ? null : await ownPart(deps.visits, deps.store, month, g.status === "ok" ? g.usersByMonth : [], names);
      const gaViews = g.status === "ok" ? g.placeViews : [];
      return {
        month,
        madeOn: today,
        ga4: g,
        own: own?.part ?? null,
        placeViews: [...gaViews.filter((v) => !own?.part.months.includes(v.month)), ...(own?.placeViews ?? [])],
        ages,
        genders,
        signups: signups.filter((s) => s.month <= month).sort((a, b) => a.month.localeCompare(b.month)),
        stamps: stamps.filter((s) => s.month <= month),
      };
    },
  };
}

/** The months of the report's year up to its month that GA4 counted nobody in, and our own counts for them. */
async function ownPart(visits: VisitStore, store: ReportStore, month: string, gaMonths: Ga4Part["usersByMonth"], names: Map<string, PlaceNames>) {
  const counted = new Set(gaMonths.filter((m) => m.new + m.returning > 0).map((m) => m.month));
  const year = month.slice(0, 4);
  const months = Array.from({ length: Number(month.slice(5, 7)) }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`).filter((m) => !counted.has(m));
  if (months.length === 0) return null;
  const mine = months.includes(month);
  // One after another: summary() itself runs up to three queries at once (the pool note in dashboard.ts).
  const daily = mine ? await visits.daily(`${month}-01`, lastDay(month)) : [];
  const summary = mine ? await visits.summary(`${month}-01`, lastDay(month), null) : null;
  const pages = await store.placePageViews(`${months[0]}-01`, lastDay(months.at(-1)!));
  return {
    part: { months, daily, regions: summary?.byCity ?? [], hiddenCityViews: summary?.hiddenCityViews ?? 0, minCityViews: MIN_CITY_VIEWS } satisfies OwnPart,
    placeViews: placeViews(pages.filter((p) => months.includes(p.month)), names),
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
      // Each look asks Google for seven reports: kept to a person's fair share.
      rateLimit: { adminWriteUser: "user.id" },
      query: t.Object({ month: t.Optional(t.String({ pattern: MONTH_PATTERN })) }),
      detail: { summary: "The monthly report: GA4 visitors, devices, browsers, regions and OS, plus registered users and stamps per place" },
    });
}
