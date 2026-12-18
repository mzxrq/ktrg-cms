import { describe, expect, test } from "bun:test";
import { Elysia } from "elysia";
import { createMemoryAuditWriter } from "../audit/audit-log";
import { createRateLimiter } from "../auth/rate-limit";
import { createMemoryRateLimitStore } from "../auth/rate-limit-memory-store";
import { createMemorySessionStore } from "../auth/session-memory-store";
import { createSessionService } from "../auth/session-service";
import type { AuthUser } from "../auth/user";
import { apiBase } from "../lib/api-errors";
import { createGa4Client, Ga4Error, ga4SettingsFrom, type Ga4Client } from "./ga4";
import { createMemoryVisitStore } from "../visits/visits";
import { createMemoryReportStore, createReportService, fromGa4, fromGa4Range, ga4Requests, placeViews, reportRoutes } from "./report";

const now = () => new Date("2026-12-16T03:00:00Z");
const SPOT = "0e5f8a3c-1111-4111-8111-111111111111";

// The PEM marker built from parts: a whole one in the source reads to the secret scan (gitleaks) as a committed key. The keys
// in these tests are made fresh on each run or are a single letter.
const PEM = (edge: "BEGIN" | "END") => `-----${edge} ${"PRIVATE"} KEY-----`;
const FAKE_KEY = `${PEM("BEGIN")}secret`;

async function testKey() {
  const pair = (await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const der = Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).toString("base64");
  // As Vercel keeps it when pasted from the JSON file: one line with \n written out.
  const pem = `${PEM("BEGIN")}\\n${der.match(/.{1,64}/g)!.join("\\n")}\\n${PEM("END")}\\n`;
  return { pem, publicKey: pair.publicKey };
}

describe("GA4 settings", () => {
  test("all three or none; a partial or malformed set is off and logged by name, never by value", () => {
    const lines: string[] = [];
    const log = (l: string) => lines.push(l);
    expect(ga4SettingsFrom({}, log)).toBeUndefined();
    expect(lines).toEqual([]);
    expect(ga4SettingsFrom({ GA4_PROPERTY_ID: "123456789" }, log)).toBeUndefined();
    expect(ga4SettingsFrom({ GA4_PROPERTY_ID: "properties/1", GA4_CLIENT_EMAIL: "a@b.iam.gserviceaccount.com", GA4_PRIVATE_KEY: FAKE_KEY }, log)).toBeUndefined();
    expect(ga4SettingsFrom({ GA4_PROPERTY_ID: "1", GA4_CLIENT_EMAIL: "someone@gmail.com", GA4_PRIVATE_KEY: FAKE_KEY }, log)).toBeUndefined();
    expect(lines.join("\n")).not.toContain("secret");
    expect(ga4SettingsFrom({ GA4_PROPERTY_ID: "123456789", GA4_CLIENT_EMAIL: "r@p.iam.gserviceaccount.com", GA4_PRIVATE_KEY: `${PEM("BEGIN")}x` }, log)?.propertyId).toBe("123456789");
  });
});

describe("GA4 client", () => {
  test("signs one read-only token request with the key, then asks each report with the token", async () => {
    const { pem, publicKey } = await testKey();
    const calls: { url: string; init: RequestInit }[] = [];
    const fakeFetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (url.endsWith("/token")) return Response.json({ access_token: "tok" });
      return Response.json({ rows: [{ dimensionValues: [{ value: "20261201" }], metricValues: [{ value: "7" }] }] });
    }) as unknown as typeof fetch;
    const ga4 = createGa4Client({ propertyId: "123456789", clientEmail: "r@p.iam.gserviceaccount.com", privateKey: pem }, { fetch: fakeFetch, now });
    const out = await ga4.run([
      { startDate: "2026-12-01", endDate: "2026-12-31", dimensions: ["date"], metrics: ["activeUsers"] },
      { startDate: "2026-01-01", endDate: "2026-12-31", dimensions: ["pagePath"], metrics: ["screenPageViews"], beginsWith: { dimension: "pagePath", value: "/spots/" } },
    ]);
    expect(out).toEqual([[["20261201", "7"]], [["20261201", "7"]]]);
    expect(calls.filter((c) => c.url.endsWith("/token"))).toHaveLength(1);

    const form = new URLSearchParams(String(calls[0]!.init.body));
    expect(form.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:jwt-bearer");
    const [h, p, s] = form.get("assertion")!.split(".") as [string, string, string];
    expect(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, Buffer.from(s, "base64url"), Buffer.from(`${h}.${p}`))).toBe(true);
    const claims = JSON.parse(Buffer.from(p, "base64url").toString()) as Record<string, unknown>;
    expect(claims).toMatchObject({ iss: "r@p.iam.gserviceaccount.com", scope: "https://www.googleapis.com/auth/analytics.readonly", aud: "https://oauth2.googleapis.com/token" });
    expect(Number(claims.exp) - Number(claims.iat)).toBe(3600);

    expect(calls[1]!.url).toBe("https://analyticsdata.googleapis.com/v1beta/properties/123456789:runReport");
    expect((calls[1]!.init.headers as Record<string, string>).authorization).toBe("Bearer tok");
    expect(JSON.parse(String(calls[2]!.init.body)).dimensionFilter.filter).toEqual({ fieldName: "pagePath", stringFilter: { matchType: "BEGINS_WITH", value: "/spots/" } });
  });

  test("a refusal is a Ga4Error with the step and status only", async () => {
    const { pem } = await testKey();
    const refuse = (async () => new Response("{\"error\":\"invalid_grant\"}", { status: 400 })) as unknown as typeof fetch;
    const ga4 = createGa4Client({ propertyId: "1", clientEmail: "r@p.iam.gserviceaccount.com", privateKey: pem }, { fetch: refuse, now });
    const err = await ga4.run([]).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Ga4Error);
    expect((err as Ga4Error).message).toBe("GA4 token failed (400)");
  });
});

describe("the report", () => {
  test("asks for the month, and for January to the month for the by-month parts", () => {
    const r = ga4Requests("2026-02");
    expect(r[0]).toMatchObject({ startDate: "2026-02-01", endDate: "2026-02-28" });
    expect(r).toHaveLength(5);
    expect(r[4]).toMatchObject({ startDate: "2026-01-01", endDate: "2026-02-28" });
    const soFar = ga4Requests("2026-12", "2026-12-16");
    expect(soFar[0]).toMatchObject({ startDate: "2026-12-01", endDate: "2026-12-16" });
    expect(soFar[4]).toMatchObject({ startDate: "2026-01-01", endDate: "2026-12-16" });
  });

  test("without a month it is this month so far", async () => {
    const r = await createReportService({ store: createMemoryReportStore(), now }).monthly();
    expect(r.month).toBe("2026-12");
    expect(r.madeOn).toBe("2026-12-16");
  });

  test("GA4's rows become days and months", () => {
    const part = fromGa4([
      [["20261202", "new", "3"], ["20261201", "returning", "5"], ["20261201", "new", "2"], ["20261201", "(not set)", "9"]],
      [["20261201", "mobile", "4"]],
      [["20261201", "Chrome", "4"]],
      [["iOS", "3"], ["Android", "8"]],
      [["202611", "new", "10"], ["202612", "returning", "4"]],
    ]);
    expect(part.visitors).toEqual([{ day: "2026-12-01", new: 2, returning: 5 }, { day: "2026-12-02", new: 3, returning: 0 }]);
    expect(part.devices).toEqual([{ day: "2026-12-01", key: "mobile", views: 4 }]);
    expect(part.os.map((o) => o.key)).toEqual(["Android", "iOS"]);
    expect(part.usersByMonth).toEqual([{ month: "2026-11", new: 10, returning: 0 }, { month: "2026-12", new: 0, returning: 4 }]);
  });

  test("place views by address: a query or trailing part still counts, other pages and deleted places do not", () => {
    const names = new Map([[SPOT, { name: "葛城一言主神社", nameEn: "Katsuragi Hitokotonushi Shrine" }]]);
    expect(placeViews([{ month: "2026-12", path: `/spots/${SPOT}`, views: 2 }, { month: "2026-12", path: `/spots/${SPOT}?stamp=1`, views: 1 }, { month: "2026-12", path: "/spots/not-a-place", views: 9 }, { month: "2026-12", path: "/spots/0e5f8a3c-2222-4222-8222-222222222222", views: 5 }], names)).toEqual([
      { spotId: SPOT, name: "葛城一言主神社", nameEn: "Katsuragi Hitokotonushi Shrine", month: "2026-12", views: 3 },
    ]);
  });

  test("our own counts stop at the report's month; without GA4 it says off, and a GA4 failure does not hide them", async () => {
    const store = createMemoryReportStore({
      signupsByMonth: [{ month: "2027-01", users: 1 }, { month: "2026-12", users: 2 }, { month: "2025-04", users: 3 }],
      stampsBySpotMonth: [{ spotId: SPOT, name: "x", nameEn: null, month: "2027-01", stamps: 1 }, { spotId: SPOT, name: "x", nameEn: null, month: "2026-11", stamps: 4 }],
      rallyStampsByMonth: [{ rallyId: SPOT, kind: "places", name: "経塚スタンプラリー", month: "2026-12", n: 3 }, { rallyId: SPOT, kind: "places", name: "経塚スタンプラリー", month: "2027-01", n: 1 }],
      rallyFinishesByMonth: [{ rallyId: SPOT, kind: "course", name: "x", month: "2027-02", n: 1 }],
    });
    const off = await createReportService({ store, now }).monthly("2026-12");
    expect(off.ga4).toEqual({ status: "off" });
    expect(off.madeOn).toBe("2026-12-16");
    expect(off.signups.map((s) => s.month)).toEqual(["2025-04", "2026-12"]);
    expect(off.stamps).toHaveLength(1);
    expect(off.rallies).toEqual({ stamps: [{ rallyId: SPOT, kind: "places", name: "経塚スタンプラリー", month: "2026-12", n: 3 }], finished: [] });

    const lines: string[] = [];
    const failing: Ga4Client = { run: async () => Promise.reject(new Ga4Error("report", 403)) };
    const failed = await createReportService({ store, ga4: failing, now, log: (l) => lines.push(l) }).monthly("2026-12");
    expect(failed.ga4).toEqual({ status: "error" });
    expect(failed.signups).toHaveLength(2);
    expect(lines).toEqual(["[report] GA4 not read: report 403"]);
  });
});

describe("our own counts: views, regions and places, every month", () => {
  const OTHER = "0e5f8a3c-2222-4222-8222-222222222222";
  async function visits() {
    const v = createMemoryVisitStore();
    for (let i = 0; i < 6; i++) await v.add("2026-12-03", { country: "JP", region: "29", city: "Gose" }, `/spots/${SPOT}`);
    await v.add("2026-12-04", { country: "JP", region: "27", city: "Sakai" }, "/");
    await v.add("2026-11-20", { country: "JP", region: "27", city: "Sakai" }, "/");
    return v;
  }
  const store = createMemoryReportStore({
    spotNames: [{ id: SPOT, name: "葛城一言主神社", nameEn: null }, { id: OTHER, name: "犬鳴山", nameEn: "Inunakisan" }],
    placePageViews: [
      { month: "2026-11", path: `/spots/${SPOT}`, views: 243 },
      { month: "2026-12", path: `/spots/${OTHER}`, views: 9 },
      { month: "2027-01", path: `/spots/${OTHER}`, views: 4 },
    ],
  });
  // GA4 started on the 16th with a few visitors who agreed: it must not replace our counts for the month.
  const ga4: Ga4Client = { run: async () => [[["20261216", "new", "8"]], [], [], [], [["202612", "new", "8"]]] };

  test("the month's views per day and region are ours even when GA4 has the month; small cities stay unnamed", async () => {
    const r = await createReportService({ store, ga4, visits: await visits(), now }).monthly("2026-12");
    expect(r.ga4.status).toBe("ok");
    expect(r.own.daily).toEqual([{ day: "2026-12-03", views: 6 }, { day: "2026-12-04", views: 1 }]);
    expect(r.own.regions).toEqual([{ country: "JP", region: "29", city: "Gose", views: 6 }]);
    expect(r.own.hiddenCityViews).toBe(1);
  });

  test("place views are ours for January to the report's month, whatever GA4 says", async () => {
    const r = await createReportService({ store, ga4, visits: await visits(), now }).monthly("2026-12");
    expect(r.placeViews).toEqual([
      { spotId: SPOT, name: "葛城一言主神社", nameEn: null, month: "2026-11", views: 243 },
      { spotId: OTHER, name: "犬鳴山", nameEn: "Inunakisan", month: "2026-12", views: 9 },
    ]);
  });

  test("a GA4 failure leaves our counts in place", async () => {
    const failing: Ga4Client = { run: async () => Promise.reject(new Ga4Error("report", 403)) };
    const r = await createReportService({ store, ga4: failing, visits: await visits(), now, log: () => {} }).monthly("2026-12");
    expect(r.ga4).toEqual({ status: "error" });
    expect(r.own.daily).toHaveLength(2);
    expect(r.placeViews).toHaveLength(2);
  });
});

describe("アクセス解析's range detail", () => {
  test("GA4 totals for the range: who came back and on what, most first", () => {
    const r = fromGa4Range([[["new", "8"], ["returning", "3"], ["(not set)", "1"]], [["mobile", "4"], ["desktop", "20"]], [["Firefox", "18"]], [["Linux", "4"]]]);
    expect(r).toEqual({ newUsers: 8, returningUsers: 3, devices: [{ key: "desktop", n: 20 }, { key: "mobile", n: 4 }], browsers: [{ key: "Firefox", n: 18 }], os: [{ key: "Linux", n: 4 }] });
  });

  test("our place views over the range, summed across months, most first; GA4 asked for exactly those days", async () => {
    const OTHER = "0e5f8a3c-2222-4222-8222-222222222222";
    const asked: string[] = [];
    const ga4: Ga4Client = { run: async (requests) => (asked.push(`${requests[0]!.startDate}..${requests[0]!.endDate}`), [[], [], [], []]) };
    const store = createMemoryReportStore({
      spotNames: [{ id: SPOT, name: "葛城一言主神社", nameEn: null }, { id: OTHER, name: "犬鳴山", nameEn: "Inunakisan" }],
      placePageViews: [
        { month: "2026-11", path: `/spots/${SPOT}`, views: 5 },
        { month: "2026-12", path: `/spots/${SPOT}`, views: 4 },
        { month: "2026-12", path: `/spots/${OTHER}`, views: 20 },
      ],
    });
    const r = await createReportService({ store, ga4, now }).range("2026-11-20", "2026-12-16");
    expect(asked).toEqual(["2026-11-20..2026-12-16"]);
    expect(r.ga4.status).toBe("ok");
    expect(r.places).toEqual([
      { spotId: OTHER, name: "犬鳴山", nameEn: "Inunakisan", views: 20 },
      { spotId: SPOT, name: "葛城一言主神社", nameEn: null, views: 9 },
    ]);
  });
});

describe("the route", () => {
  const user = (role: AuthUser["role"], n: number): AuthUser => ({ id: `${n}${n}${n}${n}${n}${n}${n}${n}-1111-4111-8111-111111111111`, email: `${role}@example.com`, role, locale: "ja" });
  const people = { admin: user("admin", 1), editor: user("editor", 2), participant: user("participant", 3) };

  async function setup() {
    const users = new Map(Object.values(people).map((u) => [u.id, { ...u }]));
    const session = createSessionService({ store: createMemorySessionStore(users).store });
    const rateLimit = createRateLimiter({ store: createMemoryRateLimitStore().store, secret: "m".repeat(32) });
    const services = { session, rateLimit, audit: createMemoryAuditWriter().writer, report: createReportService({ store: createMemoryReportStore(), now }) };
    const app = new Elysia({ prefix: "/api/v1" }).use(apiBase()).use(reportRoutes(() => services, { secureCookies: false }));
    const cookies = Object.fromEntries(await Promise.all(Object.entries(people).map(async ([role, u]) => [role, `session=${(await session.create(users.get(u.id)!)).token}`])));
    return async (as: keyof typeof people | null, path: string) => {
      const res = await app.handle(new Request(`http://localhost/api/v1${path}`, { headers: as ? { cookie: cookies[as]! } : {} }));
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    };
  }

  test("only an admin reads the report; editors and participants get 403, no session 401", async () => {
    const call = await setup();
    expect((await call("admin", "/admin/report?month=2026-12")).body).toMatchObject({ ok: true, month: "2026-12", ga4: { status: "off" } });
    for (const who of ["editor", "participant"] as const) expect((await call(who, "/admin/report?month=2026-12")).status).toBe(403);
    expect((await call(null, "/admin/report?month=2026-12")).status).toBe(401);
  });

  test("the range detail: editors and admins read it (as they read visits), participants get 403, no session 401", async () => {
    const call = await setup();
    const path = "/admin/report/range?from=2026-12-01&to=2026-12-16";
    for (const who of ["admin", "editor"] as const) expect((await call(who, path)).body).toMatchObject({ ok: true, from: "2026-12-01", to: "2026-12-16", ga4: { status: "off" } });
    expect((await call("participant", path)).status).toBe(403);
    expect((await call(null, path)).status).toBe(401);
  });

  test("the range must be two days in order, at most a year apart", async () => {
    const call = await setup();
    for (const q of ["from=2026-12-16&to=2026-12-01", "from=2024-01-01&to=2026-12-01", "from=x&to=2026-12-01", "to=2026-12-01"]) expect((await call("admin", `/admin/report/range?${q}`)).status).toBe(422);
  });

  test("the month must be YYYY-MM", async () => {
    const call = await setup();
    for (const bad of ["2026-13", "2026-1", "202612", "x"]) expect((await call("admin", `/admin/report?month=${bad}`)).status).toBe(422);
    // No month: this month so far.
    expect((await call("admin", "/admin/report")).body).toMatchObject({ ok: true, month: "2026-12" });
  });
});
