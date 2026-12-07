import { describe, expect, test } from "bun:test";
import { Elysia } from "elysia";
import { listReadRoutes, listWriteRoutes } from "../admin-lists/list-routes";
import { createMemoryAuditWriter } from "../audit/audit-log";
import { createRateLimiter } from "../auth/rate-limit";
import { createMemoryRateLimitStore } from "../auth/rate-limit-memory-store";
import { createMemorySessionStore } from "../auth/session-memory-store";
import { createSessionService } from "../auth/session-service";
import type { AuthUser } from "../auth/user";
import { apiBase } from "../lib/api-errors";
import { createMemoryNoticeStore } from "../notices/notice-memory-store";
import { noticeList } from "../notices/notice-routes";
import { createNoticeService } from "../notices/notice-service";
import { createMemorySnapshotStore } from "./snapshot-store";

// 履歴 and ゴミ箱 (2026-12-07): every list with `history` gets them through the shared list routes; notices stand in for all.
const admin: AuthUser = { id: "11111111-1111-4111-8111-111111111111", email: "admin@example.com", role: "admin", locale: "ja" };
const alice: AuthUser = { id: "22222222-2222-4222-8222-222222222222", email: "alice@example.com", role: "participant", locale: "ja" };
const ROUTE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const notice = (titleJa: string) => ({
  routeId: ROUTE, titleJa, titleEn: null, bodyJa: "工事のため通れません。", bodyEn: null, sourceUrl: "https://www.pref.nara.jp/",
  sourceNameJa: "奈良県", sourceNameEn: null, verifiedOn: "2026-10-20", expiresOn: "2026-10-31", closure: false, published: false,
});

type Json = Record<string, any>; // eslint-disable-line -- test helper: bodies are checked field by field below

function setup() {
  const users = new Map<string, AuthUser>([[admin.id, { ...admin }], [alice.id, { ...alice }]]);
  const session = createSessionService({ store: createMemorySessionStore(users).store });
  const audit = createMemoryAuditWriter();
  const mem = createMemoryNoticeStore(audit.writer, { routes: [ROUTE] });
  const services = {
    session,
    rateLimit: createRateLimiter({ store: createMemoryRateLimitStore().store, secret: "m".repeat(32) }),
    audit: audit.writer,
    notices: createNoticeService({ store: mem.store, now: () => new Date("2026-10-20T03:00:00Z") }),
    snapshots: createMemorySnapshotStore(),
  };
  const app = new Elysia({ prefix: "/api/v1" }).use(apiBase()).use(listReadRoutes(noticeList, () => services, { secureCookies: false })).use(listWriteRoutes(noticeList, () => services, { secureCookies: false }));
  const call = async (method: string, path: string, o: { cookie?: string; body?: unknown } = {}) => {
    const res = await app.handle(
      new Request(`http://localhost/api/v1/admin/lists/notices${path}`, {
        method,
        headers: { ...(o.body === undefined ? {} : { "content-type": "application/json" }), ...(o.cookie ? { cookie: o.cookie } : {}) },
        body: o.body === undefined ? undefined : JSON.stringify(o.body),
      }),
    );
    return { status: res.status, body: (await res.json()) as Json };
  };
  const login = async (u: AuthUser) => `session=${(await session.create(users.get(u.id)!)).token}`;
  return { call, login, mem };
}

describe("history and trash of an admin list", () => {
  test("signed out: 401; a participant: 403 on every history and trash route", async () => {
    const s = setup();
    const id = crypto.randomUUID();
    const sid = crypto.randomUUID();
    const cookie = await s.login(alice);
    const cases: [string, string, unknown?][] = [
      ["GET", "/trash"],
      ["POST", `/trash/${sid}/restore`],
      ["GET", `/${id}/versions`],
      ["POST", `/${id}/versions/${sid}/restore`, { updatedAt: new Date().toISOString() }],
    ];
    for (const [method, path, body] of cases) {
      expect({ path, status: (await s.call(method, path, { body })).status }).toEqual({ path, status: 401 });
      expect({ path, status: (await s.call(method, path, { cookie, body })).status }).toEqual({ path, status: 403 });
    }
  });

  test("a change keeps the old version, which can be restored, and the restore can be undone", async () => {
    const s = setup();
    const cookie = await s.login(admin);
    const made = (await s.call("POST", "", { cookie, body: notice("通行止め") })).body.item;
    const changed = (await s.call("PATCH", `/${made.id}`, { cookie, body: { updatedAt: made.updatedAt, titleJa: "通行止め（解除）" } })).body.item;
    const versions = (await s.call("GET", `/${made.id}/versions`, { cookie })).body.items;
    expect(versions.map((v: Json) => v.item.titleJa)).toEqual(["通行止め"]);

    // An old copy refused for the wrong row, then restored for its own.
    expect((await s.call("POST", `/${crypto.randomUUID()}/versions/${versions[0].id}/restore`, { cookie, body: { updatedAt: changed.updatedAt } })).status).toBe(404);
    const restored = await s.call("POST", `/${made.id}/versions/${versions[0].id}/restore`, { cookie, body: { updatedAt: changed.updatedAt } });
    expect([restored.status, restored.body.item.titleJa]).toEqual([200, "通行止め"]);
    // A stale editor copy is still a conflict.
    expect((await s.call("POST", `/${made.id}/versions/${versions[0].id}/restore`, { cookie, body: { updatedAt: changed.updatedAt } })).status).toBe(409);
    const after = (await s.call("GET", `/${made.id}/versions`, { cookie })).body.items;
    expect(after.map((v: Json) => v.item.titleJa)).toEqual(["通行止め（解除）", "通行止め"]);
  });

  test("a deleted row waits in the trash and comes back under its own id; /trash is not read as a row id", async () => {
    const s = setup();
    const cookie = await s.login(admin);
    const made = (await s.call("POST", "", { cookie, body: notice("落石") })).body.item;
    expect((await s.call("DELETE", `/${made.id}`, { cookie })).status).toBe(200);
    const trash = await s.call("GET", "/trash", { cookie });
    expect([trash.status, trash.body.items.map((t: Json) => t.item.titleJa)]).toEqual([200, ["落石"]]);
    const back = await s.call("POST", `/trash/${trash.body.items[0].id}/restore`, { cookie });
    expect([back.status, back.body.item.titleJa, back.body.item.id]).toEqual([201, "落石", made.id]);
    // Links to it work again: it is found by its old id.
    expect((await s.call("GET", `/${made.id}`, { cookie })).body.item.titleJa).toBe("落石");
    expect((await s.call("GET", "/trash", { cookie })).body.items).toEqual([]);
    expect(s.mem.rows.size).toBe(1);
    // Restoring the same copy twice finds nothing.
    expect((await s.call("POST", `/trash/${trash.body.items[0].id}/restore`, { cookie })).status).toBe(404);
  });
});
