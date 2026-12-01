import { describe, expect, test } from "bun:test";
import { Elysia } from "elysia";
import { createMemoryAuditWriter } from "../audit/audit-log";
import type { AuthUser } from "../auth/user";
import { createRateLimiter } from "../auth/rate-limit";
import { createMemoryRateLimitStore } from "../auth/rate-limit-memory-store";
import { createMemorySessionStore } from "../auth/session-memory-store";
import { createSessionService } from "../auth/session-service";
import { createCommentService, createMemoryCommentStore } from "../posts/comments";
import { EXPORT_PARTS } from "../export-parts";
import { exportRoutes } from "./export-routes";
import { createMemoryMeStore } from "./me-memory-store";
import { createMeService } from "./me-service";

const alice: AuthUser = { id: "11111111-1111-4111-8111-111111111111", email: "alice@example.com", role: "participant", locale: "ja" };
const bob: AuthUser = { id: "22222222-2222-4222-8222-222222222222", email: "bob@example.com", role: "participant", locale: "en" };
const POST = "33333333-3333-4333-8333-333333333333";
const SPOT = "44444444-4444-4444-8444-444444444444";
const ROUTE = "55555555-5555-4555-8555-555555555555";
const RALLY = "66666666-6666-4666-8666-666666666666";

function setup() {
  const users = new Map<string, AuthUser>([
    [alice.id, { ...alice }],
    [bob.id, { ...bob }],
  ]);
  const session = createSessionService({ store: createMemorySessionStore(users).store });
  const me = createMeService({ store: createMemoryMeStore(users).store, mailer: { async send() {} } });
  const audit = createMemoryAuditWriter().writer;
  const comments = createCommentService({ store: createMemoryCommentStore(audit).store, postVisible: async () => true });
  const at = new Date("2026-11-01T01:02:03Z");
  const stamps = {
    listMine: async (userId: string) => (userId === alice.id ? [{ spotId: SPOT, routeId: ROUTE, createdAt: at }] : []),
    listCompletions: async (userId: string) => (userId === alice.id ? [{ rallyId: RALLY, completedAt: at }] : []),
  };
  const rateLimit = createRateLimiter({ store: createMemoryRateLimitStore().store, secret: "m".repeat(32) });
  const app = new Elysia({ prefix: "/api/v1" }).use(exportRoutes(() => ({ me, session, rateLimit, audit, stamps, comments }), { secureCookies: false }, EXPORT_PARTS));
  const get = (cookie?: string) => app.handle(new Request("http://localhost/api/v1/me/export", { headers: cookie ? { cookie } : {} }));
  const login = async (user: AuthUser) => `session=${(await session.create(users.get(user.id)!)).token}`;
  return { get, login, comments };
}

describe("GET /me/export", () => {
  test("401 without a session", async () => {
    const { get } = setup();
    expect((await get()).status).toBe(401);
  });

  test("the caller's own profile, stamps, finished rallies and comments, as a file; never another person's", async () => {
    const { get, login, comments } = setup();
    await comments.add(alice.id, "participant", POST, "アリスの感想");
    await comments.add(bob.id, "participant", POST, "ボブの感想");
    const res = await get(await login(alice));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="katsuragi-my-data.json"');
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as Record<string, unknown> & { profile: { id: string; email: string }; comments: { body: string }[] };
    expect(body.profile).toMatchObject({ id: alice.id, email: alice.email });
    expect(body.stamps).toEqual([{ spotId: SPOT, routeId: ROUTE, createdAt: "2026-11-01T01:02:03.000Z" }]);
    expect(body.completions).toEqual([{ rallyId: RALLY, completedAt: "2026-11-01T01:02:03.000Z" }]);
    expect(body.comments.map((c) => c.body)).toEqual(["アリスの感想"]);
    // Bob gets only his own
    const bobs = (await (await get(await login(bob))).json()) as { profile: { id: string }; stamps: unknown[]; comments: { body: string }[] };
    expect([bobs.profile.id, bobs.stamps, bobs.comments.map((c) => c.body)]).toEqual([bob.id, [], ["ボブの感想"]]);
  });

  test("at most 5 downloads a quarter hour per person", async () => {
    const { get, login } = setup();
    const cookie = await login(alice);
    for (let i = 0; i < 5; i++) expect((await get(cookie)).status).toBe(200);
    expect((await get(cookie)).status).toBe(429);
  });
});
