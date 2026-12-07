import { describe, expect, test } from "bun:test";
import { Elysia } from "elysia";
import { createMemoryAuditWriter } from "../audit/audit-log";
import { createRateLimiter } from "../auth/rate-limit";
import { createMemoryRateLimitStore } from "../auth/rate-limit-memory-store";
import { createMemorySessionStore } from "../auth/session-memory-store";
import { createSessionService } from "../auth/session-service";
import type { AuthUser } from "../auth/user";
import type { ContentService } from "../content/content-service";
import { apiBase } from "../lib/api-errors";
import { createMemoryNoticeStore } from "../notices/notice-memory-store";
import { noticeList } from "../notices/notice-routes";
import { createNoticeService } from "../notices/notice-service";
import { backupRoutes } from "./backup-routes";

const admin: AuthUser = { id: "11111111-1111-4111-8111-111111111111", email: "admin@example.com", role: "admin", locale: "ja" };
const editor: AuthUser = { id: "33333333-3333-4333-8333-333333333333", email: "editor@example.com", role: "editor", locale: "ja" };
const alice: AuthUser = { id: "22222222-2222-4222-8222-222222222222", email: "alice@example.com", role: "participant", locale: "ja" };
const ROUTE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("GET /admin/backup", () => {
  test("admins only (signed out 401, participant and editor 403); the file holds the content and is recorded", async () => {
    const users = new Map<string, AuthUser>([[admin.id, admin], [editor.id, editor], [alice.id, alice]]);
    const session = createSessionService({ store: createMemorySessionStore(users).store });
    const audit = createMemoryAuditWriter();
    const notices = createNoticeService({ store: createMemoryNoticeStore(audit.writer, { routes: [ROUTE] }).store, now: () => new Date("2026-10-20T03:00:00Z") });
    await notices.create(admin.id, {
      routeId: ROUTE, titleJa: "落石", titleEn: null, bodyJa: "注意", bodyEn: null, sourceUrl: "https://www.pref.nara.jp/",
      sourceNameJa: "奈良県", sourceNameEn: null, verifiedOn: "2026-10-20", expiresOn: "2026-10-31", closure: false, published: false,
    });
    // Only what the route reads of the course service.
    const content = { listRoutes: async () => [{ id: ROUTE }], getRoute: async (id: string) => ({ id, nameJa: "友ヶ島" }) } as unknown as ContentService;
    const services = { session, rateLimit: createRateLimiter({ store: createMemoryRateLimitStore().store, secret: "m".repeat(32) }), audit: audit.writer, notices, content };
    const app = new Elysia({ prefix: "/api/v1" }).use(apiBase()).use(backupRoutes([noticeList] as never, () => services, { secureCookies: false }));
    const get = async (u?: AuthUser) => {
      const cookie = u ? `session=${(await session.create(u)).token}` : undefined;
      return app.handle(new Request("http://localhost/api/v1/admin/backup", { headers: cookie ? { cookie } : {} }));
    };
    const before = audit.rows.length;
    expect((await get()).status).toBe(401);
    expect((await get(alice)).status).toBe(403);
    expect((await get(editor)).status).toBe(403);
    const res = await get(admin);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain("attachment");
    const body = (await res.json()) as { courses: { nameJa: string }[]; content: Record<string, { titleJa: string }[]> };
    expect(body.courses.map((c) => c.nameJa)).toEqual(["友ヶ島"]);
    expect(body.content.notices!.map((n) => n.titleJa)).toEqual(["落石"]);
    expect(audit.rows.slice(before).map((r) => r.action)).toEqual(["site.backup"]);
  });
});
