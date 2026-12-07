import { describe, expect, test } from "bun:test";
import { Elysia } from "elysia";
import { createMemoryAuditWriter } from "../audit/audit-log";
import { createRateLimiter } from "../auth/rate-limit";
import { createMemoryRateLimitStore } from "../auth/rate-limit-memory-store";
import { createMemorySessionStore } from "../auth/session-memory-store";
import { createSessionService } from "../auth/session-service";
import type { AuthUser } from "../auth/user";
import { apiBase } from "../lib/api-errors";
import { listReadRoutes } from "../admin-lists/list-routes";
import { stampAdminRoutes } from "./stamp-admin-routes";
import { stampList } from "./stamp-list";
import { createMemoryStampStore } from "./stamp-memory-store";
import { stampRoutes } from "./stamp-routes";
import { createListReader } from "../admin-lists/list-service";
import { createStampService } from "./stamp-service";
import type { StampSpot } from "./stamp-types";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- test answers

const admin: AuthUser = { id: "11111111-1111-4111-8111-111111111111", email: "admin@example.com", role: "admin", locale: "ja" };
const alice: AuthUser = { id: "22222222-2222-4222-8222-222222222222", email: "alice@example.com", role: "participant", locale: "ja" };
const bob: AuthUser = { id: "33333333-3333-4333-8333-333333333333", email: "bob@example.com", role: "participant", locale: "ja" };

const SPOT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ROUTE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const HERE = { lat: 34.3, lng: 135.1 };
const spot = (over: Partial<StampSpot> = {}): StampSpot => ({
  id: SPOT_ID, routeId: ROUTE_ID, published: true, stampable: true, positionVerified: true, ...HERE, radiusM: 50, status: "open", ...over,
});

async function setup() {
  const users = new Map<string, AuthUser>([admin, alice, bob].map((u) => [u.id, { ...u }]));
  const session = createSessionService({ store: createMemorySessionStore(users).store });
  const audit = createMemoryAuditWriter();
  const mem = createMemoryStampStore(audit.writer);
  mem.spots.set(SPOT_ID, spot());
  const rateLimit = createRateLimiter({ store: createMemoryRateLimitStore().store, secret: "m".repeat(32) });
  const services = { session, rateLimit, audit: audit.writer, stamps: createStampService({ store: mem.store }), stampList: createListReader({ store: mem.listStore }) };
  const app = new Elysia({ prefix: "/api/v1" })
    .use(apiBase())
    .use(stampRoutes(() => services, { secureCookies: false }))
    .use(stampAdminRoutes(() => services, { secureCookies: false }))
    .use(listReadRoutes(stampList, () => services, { secureCookies: false }));
  const call = (method: string, path: string, opts: { cookie?: string; body?: unknown } = {}) =>
    app.handle(
      new Request(`http://localhost/api/v1${path}`, {
        method,
        headers: { ...(opts.body === undefined ? {} : { "content-type": "application/json" }), ...(opts.cookie ? { cookie: opts.cookie } : {}) },
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      }),
    );
  const login = async (u: AuthUser) => `session=${(await session.create(users.get(u.id)!)).token}`;
  const cookies = { admin: await login(admin), alice: await login(alice), bob: await login(bob) };
  const stamp = (cookie: string, body: Json = {}) =>
    call("POST", "/stamps", { cookie, body: { spotId: SPOT_ID, ...HERE, accuracyM: 10, ...body } });
  const answer = async (res: Response) => [res.status, ((await res.json()) as Json).error] as const;
  return { call, cookies, stamp, answer, mem, audit };
}

describe("a place on an admin-only course", () => {
  test("a participant is told it is not there and gets no stamp; an admin can stamp it", async () => {
    const { stamp, cookies, answer, mem } = await setup();
    mem.spots.set(SPOT_ID, spot({ adminOnly: true }));
    expect(await answer(await stamp(cookies.alice))).toEqual([404, "not_found"]);
    expect((await stamp(cookies.admin)).status).toBe(200);
  });
});

describe("a place on a 下書き course", () => {
  test("nobody can stamp it, an admin included, though the place itself is published", async () => {
    const { stamp, cookies, answer, mem } = await setup();
    mem.spots.set(SPOT_ID, spot({ routePublished: false }));
    expect(await answer(await stamp(cookies.alice))).toEqual([404, "not_found"]);
    expect(await answer(await stamp(cookies.admin))).toEqual([404, "not_found"]);
    // Once the course is published, the same press works.
    mem.spots.set(SPOT_ID, spot({ routePublished: true }));
    expect((await stamp(cookies.alice)).status).toBe(200);
  });
});

describe("a stamp queued offline and uploaded later", () => {
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
  const H = 60 * 60 * 1000;

  test("a recent press time is accepted; one older than 48 h, in the future or not a time is refused", async () => {
    const { stamp, cookies, answer } = await setup();
    expect((await stamp(cookies.alice, { scannedAt: ago(2 * H) })).status).toBe(200);
    expect(await answer(await stamp(cookies.bob, { scannedAt: ago(49 * H) }))).toEqual([422, "stale_scan"]);
    expect(await answer(await stamp(cookies.bob, { scannedAt: new Date(Date.now() + 10 * 60 * 1000).toISOString() }))).toEqual([422, "bad_time"]);
    expect((await stamp(cookies.bob, { scannedAt: "yesterday-ish" })).status).toBe(422);
    expect((await stamp(cookies.bob, { scannedAt: ago(H) })).status).toBe(200); // bob's refused tries left nothing behind
  });

  test("a place closed since: a stamp pressed before the closure is accepted, one pressed after is not", async () => {
    const { stamp, cookies, answer, mem } = await setup();
    mem.spots.set(SPOT_ID, spot({ status: "closed", statusUpdatedAt: new Date(Date.now() - H) }));
    expect(await answer(await stamp(cookies.alice))).toEqual([409, "spot_closed"]); // online: closed is closed
    expect(await answer(await stamp(cookies.alice, { scannedAt: ago(30 * 60 * 1000) }))).toEqual([409, "spot_closed"]);
    expect((await stamp(cookies.alice, { scannedAt: ago(3 * H) })).status).toBe(200);
  });
});

describe("collecting a stamp", () => {
  test("a visitor near the place gets the stamp once; stamping again is a no-op", async () => {
    const { stamp, cookies, call } = await setup();
    const first = await stamp(cookies.alice);
    expect(first.status).toBe(200);
    const body = (await first.json()) as Json;
    expect(body.stamp).toMatchObject({ spotId: SPOT_ID, flagged: false, alreadyStamped: false });

    const again = (await (await stamp(cookies.alice)).json()) as Json;
    expect(again.stamp).toMatchObject({ alreadyStamped: true, createdAt: body.stamp.createdAt });

    const mine = (await (await call("GET", "/stamps", { cookie: cookies.alice })).json()) as Json;
    expect(mine.completions).toEqual([]); // the list is there (the memory store finishes no rally)
    expect(mine.stamps).toHaveLength(1);
    expect(mine.stamps[0]).toMatchObject({ spotId: SPOT_ID, routeId: ROUTE_ID });
  });

  test("遥拝: one press at the waypoint also gives the place worshipped from it, and the other way round", async () => {
    const { stamp, cookies, call, mem } = await setup();
    const MOUND = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const CLOSED = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    // 遥拝 places (道とつながらない): their own position and range do not matter, the waypoint's do (see stamp-store).
    mem.spots.set(MOUND, spot({ id: MOUND, stampSpotId: SPOT_ID, detached: true, lat: 0, lng: 0, radiusM: 1 }));
    mem.spots.set(CLOSED, spot({ id: CLOSED, stampSpotId: SPOT_ID, detached: true, status: "closed" }));
    const first = (await (await stamp(cookies.alice)).json()) as Json;
    // A 遥拝 place closed itself is still stamped from its open waypoint (2026-11-27, user).
    expect(first.stamp.also.map((s: Json) => s.spotId).sort()).toEqual([MOUND, CLOSED].sort());
    const mine = (await (await call("GET", "/stamps", { cookie: cookies.alice })).json()) as Json;
    expect(mine.stamps.map((s: Json) => s.spotId).sort()).toEqual([SPOT_ID, MOUND, CLOSED].sort());

    const fromMound = (await (await stamp(cookies.bob, { spotId: MOUND })).json()) as Json;
    expect(fromMound.stamp).toMatchObject({ spotId: MOUND, alreadyStamped: false, also: [{ spotId: SPOT_ID, alreadyStamped: false }, { spotId: CLOSED, alreadyStamped: false }] });
    // Pressing again: both already held.
    expect(((await (await stamp(cookies.bob)).json()) as Json).stamp).toMatchObject({ alreadyStamped: true, also: [{ spotId: MOUND, alreadyStamped: true }, { spotId: CLOSED, alreadyStamped: true }] });
  });

  test("遥拝: pressed at the waypoint, the stamp follows the waypoint, so a closed one gives none; a place set to 情報のみ is never stamped", async () => {
    const { stamp, cookies, answer, mem } = await setup();
    const MOUND = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const INFO = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    // Away from the waypoint (HERE), so the press at HERE is a press at the waypoint.
    mem.spots.set(MOUND, spot({ id: MOUND, stampSpotId: SPOT_ID, detached: true, lat: 34.5, lng: 135.5 }));
    mem.spots.set(INFO, spot({ id: INFO, stampSpotId: SPOT_ID, detached: true, status: "info" }));
    expect((((await (await stamp(cookies.alice)).json()) as Json).stamp.also as Json[]).map((s) => s.spotId)).toEqual([MOUND]);
    mem.spots.set(SPOT_ID, { ...mem.spots.get(SPOT_ID)!, status: "closed", statusUpdatedAt: new Date() });
    expect(await answer(await stamp(cookies.bob, { spotId: MOUND }))).toEqual([409, "spot_closed"]);
  });

  test("遥拝: a visitor who says no to the other stamps (alone) gets only this one", async () => {
    const { stamp, cookies, mem } = await setup();
    const MOUND = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    mem.spots.set(MOUND, spot({ id: MOUND, stampSpotId: SPOT_ID, detached: true, lat: 34.5, lng: 135.5 }));
    expect(((await (await stamp(cookies.alice, { alone: true })).json()) as Json).stamp).toMatchObject({ spotId: SPOT_ID, alreadyStamped: false, also: [] });
    expect(((await (await stamp(cookies.bob)).json()) as Json).stamp.also.map((s: Json) => s.spotId)).toEqual([MOUND]);
  });

  test("遥拝 (2026-12-03): an open place is also stamped at itself, alone and cheered; closed, only at its waypoint", async () => {
    const { stamp, cookies, answer, mem } = await setup();
    const MOUND = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const SHUT = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const THERE = { lat: 34.5, lng: 135.5 };
    mem.spots.set(MOUND, spot({ id: MOUND, stampSpotId: SPOT_ID, detached: true, ...THERE }));
    mem.spots.set(SHUT, spot({ id: SHUT, stampSpotId: SPOT_ID, detached: true, status: "closed", ...THERE }));
    const atMound = (await (await stamp(cookies.alice, { spotId: MOUND, ...THERE })).json()) as Json;
    // Only the place itself: being at the mound is not being at the waypoint, so its stamps are not given.
    expect(atMound.stamp).toMatchObject({ spotId: MOUND, alreadyStamped: false, atPlace: true, also: [] });
    // Even with its waypoint closed, the open place itself still gives its stamp.
    mem.spots.set(SPOT_ID, { ...mem.spots.get(SPOT_ID)!, status: "closed", statusUpdatedAt: new Date() });
    expect(((await (await stamp(cookies.bob, { spotId: MOUND, ...THERE })).json()) as Json).stamp).toMatchObject({ spotId: MOUND, atPlace: true });
    // Closed itself: only its waypoint counts, so standing at it is too far.
    mem.spots.set(SPOT_ID, { ...mem.spots.get(SPOT_ID)!, status: "open" });
    expect(await answer(await stamp(cookies.bob, { spotId: SHUT, ...THERE }))).toEqual([409, "too_far"]);
    // At the waypoint: no cheer.
    expect(((await (await stamp(cookies.bob, { spotId: SHUT })).json()) as Json).stamp.atPlace).toBeUndefined();
  });

  test("閉鎖時のスタンプ地点: an on-trail place is stamped at its waypoint only while it is closed", async () => {
    const { stamp, cookies, answer, mem } = await setup();
    const TRAIL = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    // Far from HERE, with a fallback at SPOT_ID (which stands at HERE).
    mem.spots.set(TRAIL, spot({ id: TRAIL, stampSpotId: SPOT_ID, lat: 34.5, lng: 135.5 }));
    expect((((await (await stamp(cookies.alice)).json()) as Json).stamp.also ?? []) as Json[]).toEqual([]); // open: not here
    expect(await answer(await stamp(cookies.alice, { spotId: TRAIL }))).toEqual([409, "too_far"]); // open: at the place itself
    mem.spots.set(TRAIL, { ...mem.spots.get(TRAIL)!, status: "closed", statusUpdatedAt: new Date() });
    expect((((await (await stamp(cookies.bob)).json()) as Json).stamp.also as Json[]).map((s) => s.spotId)).toEqual([TRAIL]);
  });

  test("閉鎖時のスタンプ地点: a stamp pressed offline at the place while it was open is accepted after it closes", async () => {
    const { stamp, cookies, answer, mem } = await setup();
    const TRAIL = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    const H = 60 * 60 * 1000;
    const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
    // The place stands at a spot of its own; its fallback (SPOT_ID) is somewhere else. Closed an hour ago.
    mem.spots.set(TRAIL, spot({ id: TRAIL, stampSpotId: SPOT_ID, lat: HERE.lat + 0.02, lng: HERE.lng, status: "closed", statusUpdatedAt: new Date(Date.now() - H) }));
    const atPlace = { spotId: TRAIL, lat: HERE.lat + 0.02, lng: HERE.lng };
    // Pressed there two hours ago (it was open): checked at the place itself, not at the fallback.
    expect((await stamp(cookies.alice, { ...atPlace, scannedAt: ago(2 * H) })).status).toBe(200);
    // Pressed there after the closure: the fallback decides, and the place is far from it.
    expect(await answer(await stamp(cookies.bob, { ...atPlace, scannedAt: ago(H / 2) }))).toEqual([409, "too_far"]);
  });

  test("user B never sees user A's stamps, and stamps for themselves only", async () => {
    const { stamp, cookies, call } = await setup();
    await stamp(cookies.alice);
    const bobs = (await (await call("GET", "/stamps", { cookie: cookies.bob })).json()) as Json;
    expect(bobs.stamps).toEqual([]);
    expect(((await (await stamp(cookies.bob)).json()) as Json).stamp.alreadyStamped).toBe(false);
  });

  test("an information place offers no stamp: it looks like a place that is not there", async () => {
    const { stamp, cookies, answer, mem } = await setup();
    mem.spots.set(SPOT_ID, spot({ status: "info" }));
    expect(await answer(await stamp(cookies.alice))).toEqual([404, "not_found"]);
  });

  test("too far, rough GPS, closed place: refused with their own codes", async () => {
    const { stamp, cookies, answer, mem } = await setup();
    expect(await answer(await stamp(cookies.alice, { lat: HERE.lat + 0.01 }))).toEqual([409, "too_far"]);
    expect(await answer(await stamp(cookies.alice, { accuracyM: 101 }))).toEqual([422, "gps_accuracy_poor"]);
    mem.spots.set(SPOT_ID, spot({ status: "closed" }));
    expect(await answer(await stamp(cookies.alice))).toEqual([409, "spot_closed"]);
    expect(mem.stamps.size).toBe(0);
  });

  test("a place that is a draft, not a stamp place, unchecked, or unknown looks missing", async () => {
    const { stamp, cookies, answer, mem } = await setup();
    for (const over of [{ published: false }, { stampable: false }, { positionVerified: false }, { lat: null, lng: null }]) {
      mem.spots.set(SPOT_ID, spot(over));
      expect(await answer(await stamp(cookies.alice))).toEqual([404, "not_found"]);
    }
    expect(await answer(await stamp(cookies.alice, { spotId: crypto.randomUUID() }))).toEqual([404, "not_found"]);
  });

  test("accuracy of 50 m or worse is accepted but flagged for review", async () => {
    const { stamp, cookies, call } = await setup();
    const res = (await (await stamp(cookies.alice, { accuracyM: 60 })).json()) as Json;
    expect(res.stamp.flagged).toBe(true);
    const list = (await (await call("GET", "/admin/lists/stamps", { cookie: cookies.admin })).json()) as Json;
    expect(list.items).toHaveLength(1);
    expect(list.items[0]).toMatchObject({ flagged: true, flagReason: "low_accuracy", revoked: false });
    // Ids and the member number only: no user id, no email.
    expect(JSON.stringify(list)).not.toContain(alice.id);
  });

  test("the limits: 49 m is clean, 50 m is flagged, 100 m is accepted, 101 m is refused; exactly on the radius is near enough", async () => {
    const { stamp, cookies, answer, mem } = await setup();
    const flagged = async (body: Json, who = cookies.alice) => ((await (await stamp(who, body)).json()) as Json).stamp.flagged;
    expect(await flagged({ accuracyM: 49 })).toBe(false);
    mem.stamps.clear();
    expect(await flagged({ accuracyM: 50 })).toBe(true);
    mem.stamps.clear();
    expect(await flagged({ accuracyM: 100 })).toBe(true);
    expect(await answer(await stamp(cookies.bob, { accuracyM: 100.1 }))).toEqual([422, "gps_accuracy_poor"]);
    // A point a hair inside, and a hair outside, the 50 m radius (0.00045 degrees of latitude is about 50.04 m).
    mem.stamps.clear();
    expect((await stamp(cookies.alice, { lat: HERE.lat + 0.00044 })).status).toBe(200);
    expect(await answer(await stamp(cookies.bob, { lat: HERE.lat + 0.00046 }))).toEqual([409, "too_far"]);
  });

  test("what the store says was finished reaches the answer", async () => {
    const { mem, stamp, cookies } = await setup();
    const real = mem.store.award;
    mem.store.award = async (...args) => ({ ...(await real(...args)), finished: { routeIds: ["r1"], rallyIds: ["y1", "y2"] } });
    const res = (await (await stamp(cookies.alice)).json()) as Json;
    expect(res.stamp.finished).toEqual({ routeIds: ["r1"], rallyIds: ["y1", "y2"] });
  });

  test("the stored stamp and the answer carry no coordinates", async () => {
    const { stamp, cookies, mem } = await setup();
    const text = JSON.stringify(await (await stamp(cookies.alice, { lat: 34.30001 })).json());
    expect(text).not.toContain("34.30001");
    expect(JSON.stringify([...mem.stamps.values()])).not.toContain("135.1");
  });

  test("bad input is 422; no login is 401; too many tries is 429", async () => {
    const { stamp, cookies, call } = await setup();
    expect((await stamp(cookies.alice, { lat: 91 })).status).toBe(422);
    expect((await stamp(cookies.alice, { accuracyM: -1 })).status).toBe(422);
    expect((await stamp(cookies.alice, { spotId: "nope" })).status).toBe(422);
    expect((await call("GET", "/stamps")).status).toBe(401);
    let last = 0;
    for (let i = 0; i < 31; i++) last = (await stamp(cookies.bob, { lat: HERE.lat + 0.01 })).status;
    expect(last).toBe(429);
  });
});

describe("the admin stamps list", () => {
  const patch = (call: Awaited<ReturnType<typeof setup>>["call"], id: string, cookie: string | undefined, revoked: boolean) =>
    call("PATCH", `/admin/lists/stamps/${id}`, { cookie, body: { updatedAt: new Date().toISOString(), revoked } });

  test("a participant cannot read or change it", async () => {
    const { call, cookies } = await setup();
    const id = crypto.randomUUID();
    expect((await call("GET", "/admin/lists/stamps", { cookie: cookies.alice })).status).toBe(403);
    expect((await patch(call, id, cookies.alice, true)).status).toBe(403);
    expect((await call("GET", "/admin/lists/stamps")).status).toBe(401);
    expect((await patch(call, id, undefined, true)).status).toBe(401);
  });

  test("stamps appear on their own; revoking hides one from its owner and is audited; restoring brings it back", async () => {
    const { stamp, call, cookies, audit, answer } = await setup();
    await stamp(cookies.alice, { accuracyM: 60 });
    const item = (((await (await call("GET", "/admin/lists/stamps", { cookie: cookies.admin })).json()) as Json).items[0] as Json);
    const id = item.id as string;

    const revoked = await patch(call, id, cookies.admin, true);
    expect(revoked.status).toBe(200);
    expect(((await revoked.json()) as Json).item).toMatchObject({ id, revoked: true });
    expect(((await (await call("GET", "/stamps", { cookie: cookies.alice })).json()) as Json).stamps).toEqual([]);
    // The record stays: stamping again is refused with its own code, not "already stamped" with nothing to show.
    expect(await answer(await stamp(cookies.alice))).toEqual([409, "stamp_revoked"]);

    expect(((await (await patch(call, id, cookies.admin, false)).json()) as Json).item).toMatchObject({ revoked: false });
    expect(((await (await call("GET", "/stamps", { cookie: cookies.alice })).json()) as Json).stamps).toHaveLength(1);
    expect(audit.rows.map((r) => [r.action, r.targetId, r.actorUserId])).toEqual([
      ["stamp.revoke", id, admin.id],
      ["stamp.restore", id, admin.id],
    ]);
  });

  test("revoking twice changes nothing the second time: no second audit row", async () => {
    const { stamp, call, cookies, audit, mem } = await setup();
    await stamp(cookies.alice, { accuracyM: 60 });
    const id = [...mem.stamps.keys()][0]!;
    await patch(call, id, cookies.admin, true);
    expect((await patch(call, id, cookies.admin, true)).status).toBe(200);
    expect(audit.rows).toHaveLength(1);
  });

  test("an unknown stamp is 404", async () => {
    const { call, cookies, answer } = await setup();
    expect(await answer(await patch(call, crypto.randomUUID(), cookies.admin, true))).toEqual([404, "not_found"]);
  });
});
