import { describe, expect, test } from "bun:test";
import { Elysia } from "elysia";
import { createMemoryAuditWriter } from "../audit/audit-log";
import { can } from "../auth/permissions";
import { createRateLimiter } from "../auth/rate-limit";
import { createMemoryRateLimitStore } from "../auth/rate-limit-memory-store";
import { createMemorySessionStore } from "../auth/session-memory-store";
import { createSessionService } from "../auth/session-service";
import type { AuthUser } from "../auth/user";
import { apiBase } from "../lib/api-errors";
import type { MailMessage } from "../lib/mailer";
import { createMemoryVisitStore, createVisitService, type VisitEvent } from "../visits/visits";
import { toCsv } from "./csv";
import { createMemoryReportStore } from "./report-memory-store";
import { reportRoutes } from "./report-routes";
import { createReportService, rollUpBefore } from "./report-service";

const event = (at: string, over: Partial<VisitEvent> = {}): VisitEvent => ({
  at: new Date(at), path: "/", visitor: "new", entry: true, device: "mobile", os: "iOS", browser: "Safari", country: "JP", region: "27", city: "Sakai", ...over,
});

function setup(at = "2026-12-20T03:00:00Z") {
  let clock = new Date(at);
  const now = () => clock;
  const store = createMemoryReportStore();
  const visits = createVisitService({ store: createMemoryVisitStore(), now });
  const mail: MailMessage[] = [];
  let mailFails = false;
  const svc = createReportService({
    store: store.store, visits, now, appOrigin: "https://example.com",
    mailer: {
      async send(m) {
        if (mailFails) throw new Error("smtp down");
        mail.push(m);
      },
    },
  });
  return { store, svc, mail, visits, setNow: (iso: string) => void (clock = new Date(iso)), failMail: (v: boolean) => void (mailFails = v) };
}

describe("who may", () => {
  test.each(["report.read", "report.manage"] as const)("%s is for an admin only", (p) => {
    expect(can("admin", p)).toBe(true);
    expect(can("editor", p)).toBe(false);
    expect(can("participant", p)).toBe(false);
  });
});

describe("csv", () => {
  test("starts with a BOM for Excel, and quotes commas, quotes and newlines", () => {
    expect(toCsv([["city", "note"], ["堺,市", 'a "b"'], ["x\ny", 3]])).toBe('﻿city,note\r\n"堺,市","a ""b"""\r\n"x\ny",3\r\n');
  });
  test.each(["=1+1", "+1", "-1", "@cmd", "\t=1"])("%p cannot run as a formula", (v) => {
    expect(toCsv([[v]], false)).toContain(`'${v}`);
  });
});

describe("the monthly numbers", () => {
  test("a visit at 00:30 in Japan on the 1st belongs to the new month", async () => {
    const { store, svc } = setup();
    store.events.push(event("2026-11-30T15:30:00Z"), event("2026-11-30T14:30:00Z", { device: "desktop" }));
    expect((await svc.monthlyReport("2026-12")).devices).toEqual([{ value: "mobile", n: 1 }]);
    expect((await svc.monthlyReport("2026-11")).devices).toEqual([{ value: "desktop", n: 1 }]);
  });

  test("new and repeat count visits (first pages), not every page", async () => {
    const { store, svc } = setup();
    store.events.push(event("2026-12-02T00:00:00Z"), event("2026-12-02T00:01:00Z", { entry: false }), event("2026-12-03T00:00:00Z", { visitor: "repeat" }), event("2026-12-03T00:00:00Z", { visitor: "" }));
    const r = await svc.monthlyReport("2026-12");
    expect(r.visitorsByMonth).toHaveLength(12);
    expect(r.visitorsByMonth.at(-1)).toEqual({ month: "2026-12", new: 1, repeat: 1 });
  });

  test("pages, courses and places come by month, courses and places with their names", async () => {
    const { store, svc } = setup();
    store.routeNames.set("r1", "犬鳴山コース");
    store.spotNames.set("s1", "第一経塚");
    store.pages.push({ month: "2026-12", path: "/routes/r1", views: 7 }, { month: "2026-11", path: "/routes/r1", views: 2 }, { month: "2026-12", path: "/spots/s1", views: 4 }, { month: "2026-12", path: "/map", views: 9 }, { month: "2026-12", path: "/routes/gone", views: 1 });
    const r = await svc.monthlyReport("2026-12");
    expect(r.months.slice(-2)).toEqual(["2026-11", "2026-12"]);
    expect(r.pages[0]).toMatchObject({ name: "/map", views: 9 });
    expect(r.courses).toEqual([
      { name: "犬鳴山コース", views: 7, byMonth: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 7] },
      { name: "/routes/gone", views: 1, byMonth: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1] },
    ]);
    expect(r.spots.map((s) => s.name)).toEqual(["第一経塚"]);
  });

  test("age and gender groups under 5 people are not named; 'not answered' is its own answer", async () => {
    const { store, svc } = setup();
    store.users.ageRanges = [{ value: "30s", n: 12 }, { value: "not_answered", n: 6 }, { value: "90plus", n: 1 }, { value: "80s", n: 2 }];
    store.users.genders = [{ value: "female", n: 8 }, { value: "unspecified", n: 5 }, { value: "other", n: 1 }];
    const r = await svc.monthlyReport("2026-12");
    expect(r.ageRanges).toEqual([{ value: "30s", n: 12 }, { value: "not_answered", n: 6 }, { value: "small_groups", n: 3 }]);
    expect(r.genders).toEqual([{ value: "female", n: 8 }, { value: "unspecified", n: 5 }, { value: "small_groups", n: 1 }]);
  });

  test("the summary compares with the month before", async () => {
    const { store, svc, visits, setNow } = setup("2026-11-10T03:00:00Z");
    const h = new Headers({ "user-agent": "Mozilla/5.0" });
    await visits.record("/", h, false);
    setNow("2026-12-10T03:00:00Z");
    await visits.record("/", h, false);
    await visits.record("/map", h, false);
    store.totals.set("2026-12", { users: 50, newUsers: 8, stamps: 20 });
    store.totals.set("2026-11", { users: 42, newUsers: 5, stamps: 31 });
    expect((await svc.monthlyReport("2026-12")).summary).toEqual({ users: 50, visits: { now: 2, before: 1 }, newUsers: { now: 8, before: 5 }, stamps: { now: 20, before: 31 } });
  });

  test("a month with nothing in it is all zeros", async () => {
    const r = await setup().svc.monthlyReport("2026-12");
    expect(r.summary.visits).toEqual({ now: 0, before: 0 });
    expect(r.devices).toEqual([]);
  });
});

describe("the automatic email", () => {
  const on = { enabled: true, recipients: ["boss@example.com", "me@example.com"] };

  test("is off until an admin turns it on", async () => {
    const { svc, mail } = setup();
    expect(await svc.emailSettings()).toEqual({ enabled: false, recipients: [] });
    expect(await svc.sendDue()).toBe("off");
    expect(mail).toEqual([]);
  });

  test("cannot be on with nobody to send to", async () => {
    const { svc } = setup();
    expect(await svc.saveEmailSettings({ enabled: true, recipients: [] })).toBe(false);
  });

  test("turning it on does not send the month that already ended; the next 1st sends", async () => {
    const { svc, mail, setNow } = setup("2026-12-20T03:00:00Z");
    await svc.saveEmailSettings(on);
    expect(await svc.sendDue()).toBe("not_due");
    setNow("2027-01-01T00:05:00Z");
    expect(await svc.sendDue()).toBe("sent");
    expect(mail).toHaveLength(1);
    expect(mail[0]!.to).toBe("boss@example.com, me@example.com");
    expect(mail[0]!.subject).toContain("2026年12月");
  });

  test("saving again while it is on does not move the day it was turned on", async () => {
    const { svc, setNow } = setup("2026-12-20T03:00:00Z");
    await svc.saveEmailSettings(on);
    setNow("2027-01-01T00:01:00Z");
    await svc.saveEmailSettings({ ...on, recipients: ["boss@example.com"] });
    expect(await svc.sendDue()).toBe("sent");
  });

  test("the job run twice, also at the same moment, sends once", async () => {
    const { svc, mail, setNow } = setup();
    await svc.saveEmailSettings(on);
    setNow("2027-01-01T00:05:00Z");
    expect((await Promise.all([svc.sendDue(), svc.sendDue()])).sort()).toEqual(["already_sent", "sent"]);
    expect(await svc.sendDue()).toBe("already_sent");
    expect(mail).toHaveLength(1);
  });

  test("a send that failed is tried again by the next run", async () => {
    const { svc, mail, setNow, failMail } = setup();
    await svc.saveEmailSettings(on);
    setNow("2027-01-01T00:05:00Z");
    failMail(true);
    await expect(svc.sendDue()).rejects.toThrow();
    failMail(false);
    expect(await svc.sendDue()).toBe("sent");
    expect(mail).toHaveLength(1);
  });

  test("a test goes to the address given, while off, and uses up nothing", async () => {
    const { svc, mail } = setup();
    await svc.sendTest("admin@example.com");
    expect(mail.map((m) => m.to)).toEqual(["admin@example.com"]);
  });

  test("names from the site are escaped in the HTML", async () => {
    const { svc, mail, store } = setup();
    store.routeNames.set("r1", "<img src=x>");
    store.pages.push({ month: "2026-11", path: "/routes/r1", views: 3 });
    await svc.sendTest("admin@example.com");
    expect(mail[0]!.html).toContain("&lt;img src=x&gt;");
    expect(mail[0]!.html).not.toContain("<img src=x>");
  });
});

describe("after 2 years", () => {
  test("the cut is the start of the month, in Japan, 24 months back", () => {
    expect(rollUpBefore(new Date("2028-12-20T03:00:00Z"))).toEqual(new Date("2026-11-30T15:00:00Z"));
  });

  test("older rows become monthly totals, newer rows stay, and a second run changes nothing", async () => {
    const { store, svc, setNow } = setup();
    store.events.push(event("2026-11-10T00:00:00Z"), event("2026-11-11T00:00:00Z", { visitor: "repeat", browser: "Chrome" }), event("2026-12-10T00:00:00Z"));
    setNow("2028-12-20T03:00:00Z");
    expect(await svc.rollUp()).toBe(2);
    expect(store.events).toHaveLength(1);
    expect(await svc.rollUp()).toBe(0);
    const r = await svc.monthlyReport("2026-11");
    expect(r.visitorsByMonth.at(-1)).toEqual({ month: "2026-11", new: 1, repeat: 1 });
    expect(r.browsers).toEqual([{ value: "Chrome", n: 1 }, { value: "Safari", n: 1 }]);
  });
});

describe("the routes", () => {
  const user = (role: AuthUser["role"], n: number): AuthUser => ({ id: `${n}${n}${n}${n}${n}${n}${n}${n}-1111-4111-8111-111111111111`, email: `${role}@example.com`, role, locale: "ja" });
  const people = { admin: user("admin", 1), editor: user("editor", 2) };

  async function routes() {
    const { svc, store, mail } = setup();
    const users = new Map(Object.values(people).map((u) => [u.id, { ...u }]));
    const session = createSessionService({ store: createMemorySessionStore(users).store });
    const audit = createMemoryAuditWriter();
    const services = { session, audit: audit.writer, reports: svc, rateLimit: createRateLimiter({ store: createMemoryRateLimitStore().store, secret: "m".repeat(32) }) };
    const app = new Elysia({ prefix: "/api/v1" }).use(apiBase()).use(reportRoutes(() => services, { secureCookies: false }));
    const cookies = Object.fromEntries(await Promise.all(Object.entries(people).map(async ([role, u]) => [role, `session=${(await session.create(users.get(u.id)!)).token}`])));
    const call = (as: keyof typeof people | null, method: string, path: string, body?: unknown) =>
      app.handle(new Request(`http://localhost/api/v1/admin/reports${path}`, { method, headers: { "content-type": "application/json", ...(as ? { cookie: cookies[as]! } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }));
    return { call, store, audit, mail };
  }

  test("signed out is 401 and an editor is 403, for the export too", async () => {
    const { call } = await routes();
    for (const path of ["/monthly?month=2026-12", "/visits.csv?from=2026-12-01&to=2026-12-31", "/email-settings"]) {
      expect((await call(null, "GET", path)).status).toBe(401);
      expect((await call("editor", "GET", path)).status).toBe(403);
    }
  });

  test("the export has both end days in Japan time, nothing outside them, and is recorded", async () => {
    const { call, store, audit } = await routes();
    store.events.push(event("2026-11-30T14:59:00Z", { path: "/before" }), event("2026-11-30T15:00:00Z", { path: "/first" }), event("2026-12-02T14:59:00Z", { path: "/last", city: "=cmd" }), event("2026-12-02T15:00:00Z", { path: "/after" }));
    const res = await call("admin", "GET", "/visits.csv?from=2026-12-01&to=2026-12-02");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    const text = await res.text();
    expect(text).toContain("2026-12-01 00:00:00,/first,new,yes,mobile,iOS,Safari,JP,27,Sakai");
    expect(text).toContain("/last");
    expect(text).toContain("'=cmd");
    expect(text).not.toContain("/before");
    expect(text).not.toContain("/after");
    expect(audit.rows.map((r) => r.action)).toEqual(["report.export"]);
  });

  test("dates that make no sense are refused", async () => {
    const { call } = await routes();
    expect((await call("admin", "GET", "/visits.csv?from=2026-12-02&to=2026-12-01")).status).toBe(422);
    expect((await call("admin", "GET", "/monthly?month=2026-13")).status).toBe(422);
  });

  test("saving the email settings is recorded without the addresses; a bad address is refused", async () => {
    const { call, audit } = await routes();
    expect((await call("admin", "PUT", "/email-settings", { enabled: true, recipients: ["not an address"] })).status).toBe(422);
    expect((await call("admin", "PUT", "/email-settings", { enabled: true, recipients: [] })).status).toBe(422);
    expect((await call("admin", "PUT", "/email-settings", { enabled: true, recipients: ["boss@example.com"] })).status).toBe(200);
    expect(audit.rows.map((r) => r.action)).toEqual(["report.settings"]);
    expect(JSON.stringify(audit.rows)).not.toContain("boss@");
  });

  test("a test email goes only to the admin who asked", async () => {
    const { call, mail } = await routes();
    expect((await call("admin", "POST", "/email-test")).status).toBe(200);
    expect(mail.map((m) => m.to)).toEqual(["admin@example.com"]);
  });
});
