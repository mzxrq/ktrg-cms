import { describe, expect, test } from "bun:test";
import { Elysia } from "elysia";
import { createMemoryAuditWriter } from "../audit/audit-log";
import { createRateLimiter } from "../auth/rate-limit";
import { createMemoryRateLimitStore } from "../auth/rate-limit-memory-store";
import { createMemorySessionStore } from "../auth/session-memory-store";
import { createSessionService } from "../auth/session-service";
import type { AuthUser } from "../auth/user";
import { apiBase } from "../lib/api-errors";
import type { MailMessage } from "../lib/mailer";
import { createMemoryReportStore, createReportService } from "./report";
import { createMemoryReportMailStore, createReportMailService, previousMonth, PRINT_TOKEN_TTL_MS } from "./report-mail";
import { reportMailRoutes } from "./report-mail-routes";

let clock = new Date("2027-01-01T00:00:00Z"); // 09:00 on 1 January in Japan
const now = () => clock;
const id = (n: number) => `${n}${n}${n}${n}${n}${n}${n}${n}-1111-4111-8111-111111111111`;
const PDF = new TextEncoder().encode("%PDF-1.7 test");

function setup(users = [
  { id: id(1), email: "admin@example.com", role: "admin", locale: "ja" as const, reportEmail: true },
  { id: id(2), email: "admin-en@example.com", role: "admin", locale: "en" as const, reportEmail: true },
  { id: id(3), email: "editor@example.com", role: "editor", locale: "ja" as const, reportEmail: true },
  { id: id(4), email: "quiet@example.com", role: "admin", locale: "ja" as const },
  { id: id(5), email: "leaving@example.com", role: "admin", locale: "ja" as const, reportEmail: true, deleting: true },
]) {
  clock = new Date("2027-01-01T00:00:00Z");
  const sent: MailMessage[] = [];
  const store = createMemoryReportMailStore({ users });
  const report = createReportService({ store: createMemoryReportStore(), now });
  const service = createReportMailService({ store, report, mailer: { send: async (m) => void sent.push(m) }, appOrigin: "https://example.com", now, log: () => {} });
  return { service, sent, store };
}

describe("the monthly report email", () => {
  test("the month before: December in January", () => {
    expect(previousMonth("2027-01-01")).toBe("2026-12");
    expect(previousMonth("2026-11-30")).toBe("2026-10");
  });

  test("only subscribed admins with an email who are not being deleted get it, with the PDF, once a month", async () => {
    const { service, sent } = setup();
    const started = await service.start();
    if (!started.due) throw new Error("expected a print link");
    expect(started.month).toBe("2026-12");
    expect(await service.send("2026-12", PDF)).toEqual({ status: "not_printed" });
    expect((await service.print(started.token))?.month).toBe("2026-12");

    expect(await service.send("2026-12", PDF)).toEqual({ status: "sent", sent: 2, failed: 0 });
    expect(sent.map((m) => m.to).sort()).toEqual(["admin-en@example.com", "admin@example.com"]);
    const ja = sent.find((m) => m.to === "admin@example.com")!;
    expect(ja.subject).toContain("月次アクセス総集計レポート（2026年12月）");
    expect(ja.text).toContain("https://example.com/admin/report?month=2026-12");
    expect(ja.attachments?.[0]).toMatchObject({ filename: "葛城修験_月次アクセス総集計レポート_2026年12月.pdf", contentType: "application/pdf" });
    expect(sent.find((m) => m.to === "admin-en@example.com")!.subject).toContain("December 2026");

    // Never twice: a rerun of the job finds it sent.
    expect(await service.send("2026-12", PDF)).toEqual({ status: "already_sent" });
    expect(await service.start()).toEqual({ due: false, month: "2026-12", reason: "sent" });
    expect(sent).toHaveLength(2);
  });

  test("the print link works once and only for 10 minutes", async () => {
    const { service } = setup();
    const first = await service.start();
    if (!first.due) throw new Error("expected a print link");
    expect(await service.print(first.token)).not.toBeNull();
    expect(await service.print(first.token)).toBeNull();
    expect(await service.print("made-up")).toBeNull();

    const second = await service.start(); // a retry gets a new link
    if (!second.due) throw new Error("expected a print link");
    clock = new Date(clock.getTime() + PRINT_TOKEN_TTL_MS + 1);
    expect(await service.print(second.token)).toBeNull();
  });

  test("nobody subscribed: nothing to do; switching it on and off is the admin's own", async () => {
    const { service } = setup([{ id: id(1), email: "a@example.com", role: "admin", locale: "ja" }]);
    expect(await service.start()).toEqual({ due: false, month: "2026-12", reason: "no_subscribers" });
    await service.setSubscribed(id(1), true);
    expect(await service.subscribed(id(1))).toBe(true);
    expect((await service.start()).due).toBe(true);
  });

  test("when no email goes out the month stays unsent, so the job can run again", async () => {
    const store = createMemoryReportMailStore({ users: [{ id: id(1), email: "a@example.com", role: "admin", locale: "ja", reportEmail: true }] });
    const lines: string[] = [];
    const failing = createReportMailService({ store, report: createReportService({ store: createMemoryReportStore(), now }), mailer: { send: async () => Promise.reject(new Error("smtp down")) }, appOrigin: "https://example.com", now, log: (l) => lines.push(l) });
    const s = await failing.start();
    if (!s.due) throw new Error("expected a print link");
    await failing.print(s.token);
    expect(await failing.send("2026-12", PDF)).toEqual({ status: "failed" });
    expect((await store.mailing("2026-12"))?.sentAt).toBeNull();
    expect(lines.join("\n")).not.toContain("a@example.com");
  });
});

describe("the routes", () => {
  const secret = "c".repeat(40);
  const user = (role: AuthUser["role"], n: number): AuthUser => ({ id: id(n), email: `${role}@example.com`, role, locale: "ja" });
  const people = { admin: user("admin", 1), editor: user("editor", 2), participant: user("participant", 3) };

  async function app(cronSecret: string | null = secret) {
    const users = new Map(Object.values(people).map((u) => [u.id, { ...u }]));
    const session = createSessionService({ store: createMemorySessionStore(users).store });
    const rateLimit = createRateLimiter({ store: createMemoryRateLimitStore().store, secret: "m".repeat(32) });
    const { service, sent } = setup(Object.values(people).map((u) => ({ id: u.id, email: u.email!, role: u.role, locale: "ja" as const })));
    const services = { session, rateLimit, audit: createMemoryAuditWriter().writer, reportMail: service };
    const elysia = new Elysia({ prefix: "/api/v1" }).use(apiBase()).use(reportMailRoutes(() => services, { secureCookies: false }, cronSecret ?? undefined));
    const cookies = Object.fromEntries(await Promise.all(Object.entries(people).map(async ([role, u]) => [role, `session=${(await session.create(users.get(u.id)!)).token}`])));
    const call = async (path: string, init: { as?: keyof typeof people; method?: string; headers?: Record<string, string>; body?: BodyInit } = {}) => {
      const headers: Record<string, string> = { origin: "http://localhost", ...init.headers };
      if (init.as) headers.cookie = cookies[init.as]!;
      const res = await elysia.handle(new Request(`http://localhost/api/v1${path}`, { method: init.method ?? "GET", headers, body: init.body }));
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    };
    return { call, sent };
  }
  const json = (v: unknown) => ({ headers: { "content-type": "application/json" }, body: JSON.stringify(v) });

  test("only an admin reads or changes their own subscription; editors and participants 403, no session 401", async () => {
    const { call } = await app();
    expect((await call("/admin/report/subscription", { as: "admin" })).body).toEqual({ ok: true, subscribed: false });
    expect((await call("/admin/report/subscription", { as: "admin", method: "PUT", ...json({ subscribed: true }) })).body).toEqual({ ok: true, subscribed: true });
    expect((await call("/admin/report/subscription", { as: "admin" })).body).toEqual({ ok: true, subscribed: true });
    for (const who of ["editor", "participant"] as const) {
      expect((await call("/admin/report/subscription", { as: who })).status).toBe(403);
      expect((await call("/admin/report/subscription", { as: who, method: "PUT", ...json({ subscribed: true }) })).status).toBe(403);
    }
    expect((await call("/admin/report/subscription", { method: "PUT", ...json({ subscribed: true }) })).status).toBe(401);
  });

  test("the scheduler's steps need the secret; without one set up they do not exist; the print read needs a live link", async () => {
    const { call, sent } = await app();
    await call("/admin/report/subscription", { as: "admin", method: "PUT", ...json({ subscribed: true }) });
    const form = () => {
      const f = new FormData();
      f.set("month", "2026-12");
      f.set("file", new File([PDF], "r.pdf", { type: "application/pdf" }));
      return f;
    };
    for (const authorization of [undefined, "Bearer wrong"]) {
      expect((await call("/internal/monthly-report/start", { method: "POST", headers: authorization ? { authorization } : {} })).status).toBe(401);
      expect((await call("/internal/monthly-report/send", { method: "POST", headers: authorization ? { authorization } : {}, body: form() })).status).toBe(401);
    }
    expect((await call("/report-print")).status).toBe(401);
    expect((await call("/report-print", { headers: { "x-print-token": "made-up" } })).status).toBe(401);

    const auth = { authorization: `Bearer ${secret}` };
    const start = await call("/internal/monthly-report/start", { method: "POST", headers: auth });
    expect(start.body).toMatchObject({ ok: true, due: true, month: "2026-12" });
    expect((await call("/internal/monthly-report/send", { method: "POST", headers: auth, body: form() })).status).toBe(409);
    expect((await call("/report-print", { headers: { "x-print-token": String(start.body.token) } })).body).toMatchObject({ ok: true, month: "2026-12" });
    const notPdf = new FormData();
    notPdf.set("month", "2026-12");
    notPdf.set("file", new File(["<html>"], "r.pdf"));
    expect((await call("/internal/monthly-report/send", { method: "POST", headers: auth, body: notPdf })).status).toBe(422);
    expect((await call("/internal/monthly-report/send", { method: "POST", headers: auth, body: form() })).body).toEqual({ ok: true, status: "sent", sent: 1, failed: 0 });
    expect(sent.map((m) => m.to)).toEqual(["admin@example.com"]);

    const off = await app(null);
    expect((await off.call("/internal/monthly-report/start", { method: "POST", headers: auth })).status).toBe(404);
  });
});
