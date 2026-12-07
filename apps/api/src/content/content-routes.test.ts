import { describe, expect, test } from "bun:test";
import { Elysia } from "elysia";
import { createMemoryAuditWriter } from "../audit/audit-log";
import { createRateLimiter } from "../auth/rate-limit";
import { createMemoryRateLimitStore } from "../auth/rate-limit-memory-store";
import { createMemorySessionStore } from "../auth/session-memory-store";
import { createSessionService } from "../auth/session-service";
import type { AuthUser } from "../auth/user";
import { apiBase } from "../lib/api-errors";
import type { RoutingService } from "../routing/routing-service";
import { adminContentRoutes } from "./admin-routes";
import { createMemoryContentStore } from "./content-memory-store";
import { createContentService } from "./content-service";
import { publicContentRoutes } from "./public-routes";

const admin: AuthUser = { id: "11111111-1111-4111-8111-111111111111", email: "admin@example.com", role: "admin", locale: "ja" };
const alice: AuthUser = { id: "22222222-2222-4222-8222-222222222222", email: "alice@example.com", role: "participant", locale: "ja" };
const LINE = { type: "LineString", coordinates: [[135, 34], [135.01, 34.01]] };

const NO_ROUTING: RoutingService = { snap: async () => ({ ok: false, reason: "routing_unavailable" }) };

function setup(routing: RoutingService = NO_ROUTING) {
  const users = new Map<string, AuthUser>([[admin.id, { ...admin }], [alice.id, { ...alice }]]);
  const session = createSessionService({ store: createMemorySessionStore(users).store });
  const audit = createMemoryAuditWriter();
  const mem = createMemoryContentStore(audit.writer);
  const content = createContentService({ store: mem.store });
  const rateLimit = createRateLimiter({ store: createMemoryRateLimitStore().store, secret: "m".repeat(32) });
  const services = { session, rateLimit, audit: audit.writer, content, routing };
  const app = new Elysia({ prefix: "/api/v1" })
    .use(apiBase())
    .use(adminContentRoutes(() => services, { secureCookies: false }))
    .use(publicContentRoutes(() => services, { secureCookies: false }));
  const call = (method: string, path: string, opts: { cookie?: string; body?: unknown; ifNoneMatch?: string } = {}) =>
    app.handle(
      new Request(`http://localhost/api/v1${path}`, {
        method,
        headers: {
          ...(opts.body === undefined ? {} : { "content-type": "application/json" }),
          ...(opts.cookie ? { cookie: opts.cookie } : {}),
          ...(opts.ifNoneMatch ? { "if-none-match": opts.ifNoneMatch } : {}),
        },
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      }),
    );
  const login = async (u: AuthUser) => `session=${(await session.create(users.get(u.id)!)).token}`;
  return { call, login, audit, mem };
}
type Json = Record<string, any>; // eslint-disable-line -- test helper: bodies are checked field by field below

describe("admin routes need an admin", () => {
  const someId = crypto.randomUUID();
  const cases: [string, string, unknown?][] = [
    ["GET", "/admin/routes"],
    ["GET", `/admin/routes/${someId}`],
    ["POST", "/admin/routes", { nameJa: "x" }],
    ["PUT", "/admin/routes/order", { ids: [] }],
    ["PATCH", `/admin/routes/${someId}`, { updatedAt: new Date().toISOString() }],
    ["POST", `/admin/routes/${someId}/publish`, { updatedAt: new Date().toISOString() }],
    ["POST", `/admin/routes/${someId}/unpublish`, { updatedAt: new Date().toISOString() }],
    ["DELETE", `/admin/routes/${someId}`],
    ["POST", `/admin/routes/${someId}/spots`, { nameJa: "x" }],
    ["PUT", `/admin/routes/${someId}/spots/order`, { ids: [] }],
    ["PUT", `/admin/routes/${someId}/shared-spots/${someId}`, { position: 0 }],
    ["DELETE", `/admin/routes/${someId}/shared-spots/${someId}`],
    ["PATCH", `/admin/spots/${someId}`, { updatedAt: new Date().toISOString() }],
    ["POST", `/admin/spots/${someId}/publish`],
    ["POST", `/admin/spots/${someId}/unpublish`],
    ["DELETE", `/admin/spots/${someId}`],
    ["POST", "/admin/route-snap", { points: [{ lat: 34, lng: 135 }, { lat: 34.1, lng: 135.1 }] }],
  ];

  test("signed out: 401 on every route, with one fixed body", async () => {
    const { call } = setup();
    for (const [method, path, body] of cases) {
      const res = await call(method, path, { body });
      expect({ method, path, status: res.status }).toEqual({ method, path, status: 401 });
      expect(await res.json()).toEqual({ ok: false, error: "unauthenticated" });
    }
  });

  test("a participant: 403 on every route, and nothing changes", async () => {
    const { call, login, audit } = setup();
    const cookie = await login(alice);
    for (const [method, path, body] of cases) {
      const res = await call(method, path, { cookie, body });
      expect({ method, path, status: res.status }).toEqual({ method, path, status: 403 });
      expect(await res.json()).toEqual({ ok: false, error: "forbidden" });
    }
    expect(audit.rows).toHaveLength(0);
  });
});

/**
 * A new course made by an admin. `published` (the default) does its own 公開する straight in the store, as most tests are
 * about what comes after; the 公開する endpoint itself, with its checks, is tested in "a course's own 公開する".
 */
async function createdCourse(published = true) {
  const s = setup();
  const cookie = await s.login(admin);
  const res = await s.call("POST", "/admin/routes", { cookie, body: { nameJa: "甲山から孝子越え", prefecture: "wakayama" } });
  expect(res.status).toBe(201);
  let route = ((await res.json()) as Json).route as Json;
  if (published) {
    expect(await s.mem.store.setRoutePublished(admin.id, route.id, new Date(route.updatedAt), true)).toMatchObject({ published: true });
    route = ((await (await s.call("GET", `/admin/routes/${route.id}`, { cookie })).json()) as Json).route as Json;
  }
  return { ...s, cookie, route };
}

describe("a course's own 公開する", () => {
  /** A 下書き course with one published, checked stamp place on it. */
  async function draftWithPlace() {
    const s = await createdCourse(false);
    const made = await s.call("POST", `/admin/routes/${s.route.id}/spots`, { cookie: s.cookie, body: { nameJa: "虎島の経塚", lat: 34.3, lng: 135.1 } });
    const spot = ((await made.json()) as Json).spot as Json;
    expect((await s.call("POST", `/admin/spots/${spot.id}/publish`, { cookie: s.cookie })).status).toBe(200);
    return { ...s, spot };
  }
  const ready = { descriptionJa: "海から山へ。", geometry: LINE, lineVerified: true, lineSource: "公式サイト" };

  test("a new course starts as a draft, listed as 準備中, and none of its places reach visitors, published or not", async () => {
    const { call, route, spot } = await draftWithPlace();
    expect(route.published).toBe(false);
    const detail = (await (await call("GET", `/routes/${route.id}`)).json()) as Json;
    expect([detail.route.status, detail.spots, detail.points]).toEqual(["soon", [], []]);
    expect(((await (await call("GET", "/routes")).json()) as Json).routes.map((r: Json) => [r.id, r.status])).toEqual([[route.id, "soon"]]);
    expect((await call("GET", `/spots/${spot.id}`)).status).toBe(404);
    expect(((await (await call("GET", "/spots/status")).json()) as Json).spots).toEqual([]);
  });

  test("公開する refuses a course that misses a required item, and changes nothing", async () => {
    const { call, cookie, route, audit } = await draftWithPlace();
    const res = await call("POST", `/admin/routes/${route.id}/publish`, { cookie, body: { updatedAt: route.updatedAt } });
    expect([res.status, ((await res.json()) as Json).error]).toEqual([409, "route_not_ready"]);
    expect(audit.rows.map((r) => r.action)).not.toContain("route.publish");
    // A checked line, a description, but no published stamp place: still not ready.
    const bare = await createdCourse(false);
    const saved = ((await (await bare.call("PATCH", `/admin/routes/${bare.route.id}`, { cookie: bare.cookie, body: { updatedAt: bare.route.updatedAt, ...ready } })).json()) as Json).route as Json;
    const none = await bare.call("POST", `/admin/routes/${bare.route.id}/publish`, { cookie: bare.cookie, body: { updatedAt: saved.updatedAt } });
    expect([none.status, ((await none.json()) as Json).error]).toEqual([409, "route_not_ready"]);
  });

  test("公開する takes only the saved version the editor saw, then visitors get the course; 公開をやめる takes it back", async () => {
    const { call, cookie, route, spot, audit } = await draftWithPlace();
    const saved = ((await (await call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt: route.updatedAt, ...ready } })).json()) as Json).route as Json;
    // The version before the save is stale: a conflict, not a publish.
    const stale = await call("POST", `/admin/routes/${route.id}/publish`, { cookie, body: { updatedAt: route.updatedAt } });
    expect([stale.status, ((await stale.json()) as Json).error]).toEqual([409, "conflict"]);

    const done = await call("POST", `/admin/routes/${route.id}/publish`, { cookie, body: { updatedAt: saved.updatedAt } });
    expect(done.status).toBe(200);
    const published = ((await done.json()) as Json).route as Json;
    expect(published.published).toBe(true);
    const detail = (await (await call("GET", `/routes/${route.id}`)).json()) as Json;
    expect([detail.route.status, detail.spots.map((s: Json) => s.id)]).toEqual(["ready", [spot.id]]);
    expect((await call("GET", `/spots/${spot.id}`)).status).toBe(200);

    const back = await call("POST", `/admin/routes/${route.id}/unpublish`, { cookie, body: { updatedAt: published.updatedAt } });
    expect([back.status, (((await back.json()) as Json).route as Json).published]).toEqual([200, false]);
    expect((await call("GET", `/spots/${spot.id}`)).status).toBe(404);
    expect((((await (await call("GET", `/routes/${route.id}`)).json()) as Json).route as Json).status).toBe("soon");
    expect(audit.rows.filter((r) => r.action.startsWith("route.") && r.action.endsWith("publish")).map((r) => [r.action, r.targetId])).toEqual([
      ["route.publish", route.id],
      ["route.unpublish", route.id],
    ]);
  });

  test("an unknown course is 404 for both", async () => {
    const { call, cookie } = await createdCourse(false);
    const body = { updatedAt: new Date().toISOString() };
    expect((await call("POST", `/admin/routes/${crypto.randomUUID()}/publish`, { cookie, body })).status).toBe(404);
    expect((await call("POST", `/admin/routes/${crypto.randomUUID()}/unpublish`, { cookie, body })).status).toBe(404);
  });
});

describe("an admin edits a route and its places", () => {
  const created = () => createdCourse();

  test("other languages: saved per field, trimmed, cleared with null, English untouched, never shown to visitors", async () => {
    const { call, cookie, route } = await created();
    const patch = async (updatedAt: unknown, translations: unknown) =>
      ((await (await call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt, translations } })).json()) as Json).route as Json;
    const first = await patch(route.updatedAt, { de: { name: "  Koyama-Weg ", description: "Text" }, th: { name: "   " } });
    expect(first.translations).toEqual({ de: { name: "Koyama-Weg", description: "Text" } });
    expect(first.nameEn).toBeNull();
    const second = await patch(first.updatedAt, { de: { name: null }, fr: { name: "Chemin" } });
    expect(second.translations).toEqual({ de: { description: "Text" }, fr: { name: "Chemin" } });
    // A language the site does not offer is dropped, like any unknown field.
    const unknown = await patch(second.updatedAt, { xx: { name: "?" } });
    expect(unknown.translations).toEqual(second.translations);
    const visitor = (await (await call("GET", `/routes/${route.id}`)).json()) as Json;
    expect(Object.keys(visitor.route as Json)).not.toContain("translations");
  });

  test("a place is shared with another course (first by default), shown there apart from its own places, and unshared", async () => {
    const { call, cookie, route } = await created();
    const next = (((await (await call("POST", "/admin/routes", { cookie, body: { nameJa: "孝子越えから先" } })).json()) as Json).route as Json).id as string;
    const eki = (((await (await call("POST", `/admin/routes/${route.id}/spots`, { cookie, body: { nameJa: "孝子駅" } })).json()) as Json).spot as Json).id as string;

    expect((await call("PUT", `/admin/routes/${route.id}/shared-spots/${eki}`, { cookie, body: {} })).status).toBe(422); // its own course
    expect((await call("PUT", `/admin/routes/${next}/shared-spots/${crypto.randomUUID()}`, { cookie, body: {} })).status).toBe(404);
    expect((await call("PUT", `/admin/routes/${next}/shared-spots/${eki}`, { cookie, body: {} })).status).toBe(200);

    const there = (await (await call("GET", `/admin/routes/${next}`, { cookie })).json()) as Json;
    expect(there.spots).toEqual([]);
    expect((there.shared as Json[]).map((s) => ({ id: s.id, routeId: s.routeId, position: s.position }))).toEqual([{ id: eki, routeId: route.id, position: 0 }]);

    expect((await call("DELETE", `/admin/routes/${next}/shared-spots/${eki}`, { cookie })).status).toBe(200);
    expect((await call("DELETE", `/admin/routes/${next}/shared-spots/${eki}`, { cookie })).status).toBe(404);
  });

  test("create, read back, save with updatedAt, and a stale save is 409 conflict", async () => {
    const { call, cookie, route } = await created();
    expect(route).toMatchObject({ nameJa: "甲山から孝子越え", prefecture: "wakayama" });
    const ok = await call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt: route.updatedAt, nameEn: "Koyama", geometry: LINE, walkStyle: "out_and_back" } });
    expect(ok.status).toBe(200);
    const saved = ((await ok.json()) as Json).route as Json;
    expect(saved).toMatchObject({ nameEn: "Koyama", distanceKm: 1.44, walkStyle: "out_and_back" });
    const stale = await call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt: route.updatedAt, nameEn: "Overwritten" } });
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ ok: false, error: "conflict" });
    const got = ((await (await call("GET", `/admin/routes/${route.id}`, { cookie })).json()) as Json).route as Json;
    expect(got.nameEn).toBe("Koyama");
  });

  test("the grading levels are saved and can be cleared", async () => {
    const { call, cookie, route } = await created();
    const patch = (body: unknown, updatedAt: string) => call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt, ...(body as object) } });
    const first = await patch({ physicalLevel: 3, technicalLevel: "B", nameKana: " ともがしま " }, route.updatedAt);
    expect(first.status).toBe(200);
    const got = async () => ((await (await call("GET", `/admin/routes/${route.id}`, { cookie })).json()) as Json).route as Json;
    const saved = await got();
    expect(saved).toMatchObject({ physicalLevel: 3, technicalLevel: "B", nameKana: "ともがしま" });
    expect((await patch({ physicalLevel: null, technicalLevel: null }, saved.updatedAt as string)).status).toBe(200);
    expect(await got()).toMatchObject({ physicalLevel: null, technicalLevel: null });
  });

  test("access points are saved in order, trimmed, with empty rows dropped; bad ones are refused", async () => {
    const { call, cookie, route } = await created();
    const patch = (body: unknown, updatedAt: string) => call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt, ...(body as object) } });
    const rows = [
      { type: "train", nameJa: " 加太駅 ", nameEn: "Kada Sta.", noteJa: "南海加太線", noteEn: null },
      { type: "ferry", nameJa: "友ヶ島汽船", nameEn: null, noteJa: null, noteEn: null },
      { type: "bus", nameJa: "  ", nameEn: null, noteJa: null, noteEn: null },
    ];
    expect((await patch({ accessPoints: rows }, route.updatedAt)).status).toBe(200);
    const got = ((await (await call("GET", `/admin/routes/${route.id}`, { cookie })).json()) as Json).route as Json;
    expect(got.accessPoints).toEqual([
      { type: "train", nameJa: "加太駅", nameEn: "Kada Sta.", noteJa: "南海加太線", noteEn: null },
      { type: "ferry", nameJa: "友ヶ島汽船", nameEn: null, noteJa: null, noteEn: null },
    ]);
    const next = got.updatedAt as string;
    expect((await patch({ accessPoints: [{ type: "plane", nameJa: "x", nameEn: null, noteJa: null, noteEn: null }] }, next)).status).toBe(422);
    expect((await patch({ accessPoints: Array.from({ length: 11 }, () => rows[0]) }, next)).status).toBe(422);
  });

  test("an access point may carry an https link; any other kind of link is refused", async () => {
    const { call, cookie, route } = await created();
    const patch = (body: unknown, updatedAt: string) => call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt, ...(body as object) } });
    const row = (url: string | null) => ({ type: "bus", nameJa: "高田五條線", nameEn: null, noteJa: null, noteEn: null, url });
    expect((await patch({ accessPoints: [row(" https://example.com/bus ")] }, route.updatedAt)).status).toBe(200);
    const got = ((await (await call("GET", `/admin/routes/${route.id}`, { cookie })).json()) as Json).route as Json;
    expect((got.accessPoints as Json[])[0]!.url).toBe("https://example.com/bus");
    const next = got.updatedAt as string;
    expect((await patch({ accessPoints: [row("http://example.com")] }, next)).status).toBe(422);
    expect((await patch({ accessPoints: [row("javascript:alert(1)")] }, next)).status).toBe(422);
  });

  test("a waypoint's fly-along stays 3 to 15 seconds or empty, and its switch is yes, no or automatic", async () => {
    const { call, cookie, route } = await created();
    const made = (await (await call("POST", `/admin/routes/${route.id}/spots`, { cookie, body: { nameJa: "孝子駅" } })).json()) as Json;
    const s = made.spot as Json;
    const patch = (body: object) => call("PATCH", `/admin/spots/${s.id as string}`, { cookie, body: { updatedAt: s.updatedAt, ...body } });
    expect((await patch({ flySeconds: 2 })).status).toBe(422);
    expect((await patch({ flySeconds: 16 })).status).toBe(422);
    expect((await patch({ flyShow: "yes" })).status).toBe(422);
    expect((await patch({ flyNoteJa: "あ".repeat(201) })).status).toBe(422);
    const body = (await (await patch({ flySeconds: 15, flyShow: null })).json()) as Json;
    expect(body.spot).toMatchObject({ flySeconds: 15, flyShow: null });
  });

  test("a route's far distance is 500 m to 200 km or empty, and visitors get it", async () => {
    const { call, cookie, route } = await created();
    const patch = (body: unknown, updatedAt: string) => call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt, ...(body as object) } });
    expect((await patch({ farDistanceM: 100 }, route.updatedAt)).status).toBe(422);
    expect((await patch({ farDistanceM: 250000 }, route.updatedAt)).status).toBe(422);
    expect((await patch({ farDistanceM: 8000 }, route.updatedAt)).status).toBe(200);
    const listed = (((await (await call("GET", "/routes")).json()) as Json).routes as Json[]).find((r) => r.id === route.id)!;
    expect(listed.farDistanceM).toBe(8000);
  });

  test("a course area is a box inside Japan set by an editor; visitors get it as the course's bounds, also before the course is open, and null brings the automatic box back", async () => {
    const { call, cookie, route } = await created();
    const patch = (body: unknown, updatedAt: string) => call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt, ...(body as object) } });
    const area = { west: 135.0, south: 34.2, east: 135.3, north: 34.4 };
    // A box that is upside down, outside Japan or as big as a country is refused.
    expect((await patch({ area: { west: 135.3, south: 34.2, east: 135.0, north: 34.4 } }, route.updatedAt)).status).toBe(422);
    expect((await patch({ area: { west: -30, south: 20, east: -29, north: 21 } }, route.updatedAt)).status).toBe(422);
    expect((await patch({ area: { west: 125, south: 24, east: 145, north: 44 } }, route.updatedAt)).status).toBe(422);
    const saved = (await patch({ area }, route.updatedAt)).status;
    expect(saved).toBe(200);
    const bounds = async () => (((await (await call("GET", "/routes")).json()) as Json).routes as Json[]).find((r) => r.id === route.id)!.bounds;
    expect(await bounds()).toEqual(area); // no line, no published place yet: the box still shows
    const fresh = ((await (await call("GET", `/admin/routes/${route.id}`, { cookie })).json()) as Json).route as Json;
    expect(fresh.area).toEqual(area);
    expect((await patch({ area: null }, fresh.updatedAt as string)).status).toBe(200);
    expect(await bounds()).toBeNull();
  });

  test("a route lists the cities it runs through in walking order; blanks and repeats are dropped, and visitors get the list", async () => {
    const { call, cookie, route } = await created();
    const patch = (body: unknown, updatedAt: string) => call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt, ...(body as object) } });
    const fresh = () => ((call("GET", `/admin/routes/${route.id}`, { cookie }).then((r) => r.json())) as Promise<Json>).then((j) => j.route as Json);
    expect(((await fresh()).municipalities as string[])).toEqual([]);
    expect((await patch({ municipalities: ["和歌山市", " 岬町 ", "", "岬町"] }, route.updatedAt)).status).toBe(200);
    const got = await fresh();
    expect(got.municipalities).toEqual(["和歌山市", "岬町"]);
    expect("municipality" in got).toBe(false);
    const listed = (((await (await call("GET", "/routes")).json()) as Json).routes as Json[]).find((r) => r.id === route.id)!;
    expect(listed.municipalities).toEqual(["和歌山市", "岬町"]);
    const next = got.updatedAt as string;
    expect((await patch({ municipalities: Array.from({ length: 9 }, (_, i) => `市${i}`) }, next)).status).toBe(422);
    expect((await patch({ municipalities: ["あ".repeat(101)] }, next)).status).toBe(422);
    expect((await patch({ municipalities: "和歌山市" }, next)).status).toBe(422);
    expect((await patch({ municipalities: [] }, next)).status).toBe(200);
    expect((await fresh()).municipalities).toEqual([]);
  });

  test("a station position needs a source to be 'checked'; visitors never get an unchecked one", async () => {
    const { call, cookie, route, mem } = await created();
    const patch = (body: unknown, updatedAt: string) => call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt, ...(body as object) } });
    const row = (extra: object) => ({ type: "train", nameJa: "加太駅", nameEn: null, noteJa: null, noteEn: null, ...extra });
    const pos = { lat: 34.2, lng: 135.1, serves: "start" };
    expect((await patch({ accessPoints: [row({ ...pos, checked: true })] }, route.updatedAt)).status).toBe(422); // no source
    expect((await patch({ accessPoints: [row({ lat: 34.2 })] }, route.updatedAt)).status).toBe(422); // half a position
    expect((await patch({ accessPoints: [row({ lat: 99, lng: 135 })] }, route.updatedAt)).status).toBe(422);
    expect((await patch({ accessPoints: [row({ ...pos, source: " 南海電鉄 " }), row({ ...pos, nameJa: "別の駅", checked: true, source: "南海電鉄" })] }, route.updatedAt)).status).toBe(200);
    const got = ((await (await call("GET", `/admin/routes/${route.id}`, { cookie })).json()) as Json).route as Json;
    expect((got.accessPoints as Json[])[0]).toMatchObject({ lat: 34.2, lng: 135.1, serves: "start", source: "南海電鉄" }); // the editor sees everything
    const place = (((await (await call("POST", `/admin/routes/${route.id}/spots`, { cookie, body: { nameJa: "S" } })).json()) as Json).spot) as Json;
    await mem.store.setPublished(admin.id, place.id as string, true); // a coming-soon course sends no stations at all
    const listed = (((await (await call("GET", "/routes")).json()) as Json).routes as Json[]).find((r) => r.id === route.id)!;
    const [unchecked, checked] = listed.accessPoints as Json[];
    expect(unchecked).not.toHaveProperty("lat");
    expect(unchecked).not.toHaveProperty("source");
    expect(unchecked).toHaveProperty("serves", "start");
    expect(checked).toMatchObject({ lat: 34.2, lng: 135.1, checked: true });
  });

  test("the video's update time moves only when its address changes; visitors get it with the route's own", async () => {
    const { call, cookie, route } = await created();
    const patch = async (body: unknown, updatedAt: string) => {
      const r = await call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt, ...(body as object) } });
      expect(r.status).toBe(200);
      return ((await r.json()) as Json).route as Json;
    };
    const first = await patch({ videoUrl: "https://www.youtube.com/watch?v=abcdefghijk" }, route.updatedAt);
    expect(typeof first.videoUpdatedAt).toBe("string");
    const same = await patch({ videoUrl: "https://www.youtube.com/watch?v=abcdefghijk", nameEn: "x" }, first.updatedAt as string);
    expect(same.videoUpdatedAt).toBe(first.videoUpdatedAt);
    // Subtitles belong to the file: they are on once uploaded, and off again when the video is replaced.
    expect(first.videoSubtitles).toBe(false);
    const withSubs = await patch({ videoSubtitles: true }, same.updatedAt as string);
    expect(withSubs.videoSubtitles).toBe(true);
    const replaced = await patch({ videoUrl: "https://www.youtube.com/watch?v=zzzzzzzzzzz" }, withSubs.updatedAt as string);
    expect(replaced.videoSubtitles).toBe(false);
    const gone = await patch({ videoUrl: null }, replaced.updatedAt as string);
    expect(gone.videoUpdatedAt).toBeNull();
    const listed = (((await (await call("GET", "/routes")).json()) as Json).routes as Json[]).find((r) => r.id === route.id)!;
    expect(typeof listed.updatedAt).toBe("string");
    expect(listed.videoUpdatedAt).toBeNull();
  });

  test("bad input: 400 invalid_line / invalid_video_url, 422 for the wrong shape", async () => {
    const { call, cookie, route } = await created();
    const patch = (body: unknown) => call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt: route.updatedAt, ...(body as object) } });
    const line = await patch({ geometry: { type: "LineString", coordinates: [[135, 34]] } });
    expect([line.status, await line.json()]).toEqual([400, { ok: false, error: "invalid_line" }]);
    const video = await patch({ videoUrl: "https://example.com/x" });
    expect([video.status, await video.json()]).toEqual([400, { ok: false, error: "invalid_video_url" }]);
    expect((await patch({ prefecture: "tokyo" })).status).toBe(422);
    expect((await patch({ walkStyle: "zigzag" })).status).toBe(422);
    expect((await patch({ distanceKm: -1 })).status).toBe(422);
    expect((await patch({ physicalLevel: 0 })).status).toBe(422);
    expect((await patch({ physicalLevel: 11 })).status).toBe(422);
    expect((await patch({ technicalLevel: "F" })).status).toBe(422);
    expect((await call("PATCH", `/admin/routes/not-a-uuid`, { cookie, body: { updatedAt: route.updatedAt } })).status).toBe(422);
    expect((await call("POST", "/admin/routes", { cookie, body: { nameJa: "" } })).status).toBe(422);
  });

  test("a place: draft first, a checked position names its source, publishing works, and visitors see it", async () => {
    const { call, cookie, route } = await created();
    const made = await call("POST", `/admin/routes/${route.id}/spots`, { cookie, body: { nameJa: "虎島の経塚", lat: 34.3, lng: 135.1 } });
    expect(made.status).toBe(201);
    let spot = ((await made.json()) as Json).spot as Json;
    const publish = () => call("POST", `/admin/spots/${spot.id}/publish`, { cookie });
    const checked = await call("PATCH", `/admin/spots/${spot.id}`, { cookie, body: { updatedAt: spot.updatedAt, positionVerified: true } });
    expect([checked.status, ((await checked.json()) as Json).error]).toEqual([400, "source_required"]);
    const withSource = await call("PATCH", `/admin/spots/${spot.id}`, { cookie, body: { updatedAt: spot.updatedAt, positionVerified: true, positionSource: "公式サイト" } });
    spot = ((await withSource.json()) as Json).spot as Json;
    const allowed = await call("PATCH", `/admin/spots/${spot.id}`, { cookie, body: { updatedAt: spot.updatedAt, permissionConfirmed: true } });
    spot = ((await allowed.json()) as Json).spot as Json;

    // Not public yet.
    expect((await call("GET", `/spots/${spot.id}`)).status).toBe(404);
    expect((await publish()).status).toBe(200);
    const pub = (await (await call("GET", `/spots/${spot.id}`)).json()) as Json;
    expect(pub.spot).toMatchObject({ nameJa: "虎島の経塚", position: { lat: 34.3, lng: 135.1, verified: true } });
    const detail = (await (await call("GET", `/routes/${route.id}`)).json()) as Json;
    expect(detail.spots).toHaveLength(1);
    expect(detail.route.status).toBe("ready");
    expect((await call("POST", `/admin/spots/${spot.id}/unpublish`, { cookie })).status).toBe(200);
    expect((await call("GET", `/spots/${spot.id}`)).status).toBe(404);
  });

  test("GET /spots/status: published places only, 304 on the same ETag, new ETag after a status change", async () => {
    const { call, cookie, route } = await created();
    const made = await call("POST", `/admin/routes/${route.id}/spots`, { cookie, body: { nameJa: "虎島の経塚", lat: 34.3, lng: 135.1 } });
    let spot = ((await made.json()) as Json).spot as Json;
    const patch = async (body: object) => {
      spot = ((await (await call("PATCH", `/admin/spots/${spot.id}`, { cookie, body: { updatedAt: spot.updatedAt, ...body } })).json()) as Json).spot as Json;
    };
    await patch({ positionVerified: true, positionSource: "公式サイト", permissionConfirmed: true });

    const draft = (await (await call("GET", "/spots/status")).json()) as Json;
    expect(draft.spots).toEqual([]);

    spot = ((await (await call("POST", `/admin/spots/${spot.id}/publish`, { cookie })).json()) as Json).spot as Json; // publishing moves updatedAt
    const first = await call("GET", "/spots/status");
    const etag = first.headers.get("etag")!;
    expect(((await first.json()) as Json).spots).toEqual([
      { id: spot.id, status: "open", statusNoteJa: null, statusNoteEn: null, statusUpdatedAt: null },
    ]);

    const same = await call("GET", "/spots/status", { ifNoneMatch: etag });
    expect([same.status, await same.text()]).toEqual([304, ""]);

    await patch({ status: "closed", statusNoteJa: "落石のため通行止め" });
    const changed = await call("GET", "/spots/status", { ifNoneMatch: etag });
    expect([changed.status, changed.headers.get("etag") === etag]).toEqual([200, false]);
    expect(((await changed.json()) as Json).spots[0]).toMatchObject({ status: "closed", statusNoteJa: "落石のため通行止め" });
  });

  test("deleting a route that still has a place is 409 route_has_places", async () => {
    const { call, cookie, route } = await created();
    await call("POST", `/admin/routes/${route.id}/spots`, { cookie, body: { nameJa: "場所" } });
    const res = await call("DELETE", `/admin/routes/${route.id}`, { cookie });
    expect([res.status, await res.json()]).toEqual([409, { ok: false, error: "route_has_places" }]);
  });

  test("a missing route or place is 404", async () => {
    const { call, cookie } = await created();
    const id = crypto.randomUUID();
    expect((await call("GET", `/admin/routes/${id}`, { cookie })).status).toBe(404);
    expect((await call("POST", `/admin/spots/${id}/publish`, { cookie })).status).toBe(404);
    expect((await call("GET", `/routes/${id}`)).status).toBe(404);
  });

  test("changes are audited with the admin's id", async () => {
    const { call, cookie, route, audit } = await created();
    await call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt: route.updatedAt, nameEn: "x" } });
    // route.publish: createdCourse publishes the test course, and that is audited like any change.
    expect(audit.rows.map((r) => [r.action, r.actorUserId])).toEqual([["route.create", admin.id], ["route.publish", admin.id], ["route.update", admin.id]]);
  });
});

describe("what visitors read", () => {
  test("no login needed; every route is listed, with coming-soon ones marked", async () => {
    const { call, login } = setup();
    const cookie = await login(admin);
    await call("POST", "/admin/routes", { cookie, body: { nameJa: "準備中のルート" } });
    const res = await call("GET", "/routes");
    expect(res.status).toBe(200);
    const body = (await res.json()) as Json;
    expect(body.routes.map((r: Json) => [r.nameJa, r.status])).toEqual([["準備中のルート", "soon"]]);
  });

  test("a coming-soon course gives its name, not its reading, in the list and by its own address", async () => {
    const { call, login } = setup();
    const cookie = await login(admin);
    const texts = { descriptionJa: "下書きの説明", historyJa: "下書きの歴史", accessJa: "下書きの行き方", sourceJa: "下書きの出典", videoUrl: "https://www.youtube.com/watch?v=abcdefghijk" };
    const route = ((await (await call("POST", "/admin/routes", { cookie, body: { nameJa: "準備中のルート", ...texts } })).json()) as Json).route as Json;
    for (const path of ["/routes", `/routes/${route.id}`]) {
      const sent = await (await call("GET", path)).text();
      expect(sent).toContain("準備中のルート");
      for (const words of Object.values(texts)) expect(sent).not.toContain(words);
    }
  });

  test("a drawn line is not sent until it is checked against a source", async () => {
    const { call, login } = setup();
    const cookie = await login(admin);
    const route = ((await (await call("POST", "/admin/routes", { cookie, body: { nameJa: "R", geometry: LINE } })).json()) as Json).route as Json;
    const read = async () => ((await (await call("GET", `/routes/${route.id}`)).json()) as Json).route as Json;
    expect(route.lineVerified).toBe(false);
    expect((await read()).line).toBeNull();
    expect((await (await call("GET", "/routes")).json() as Json).routes[0]).toMatchObject({ sketch: null, bounds: null });
    const noSource = await call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt: route.updatedAt, lineVerified: true } });
    expect([noSource.status, ((await noSource.json()) as Json).error]).toEqual([400, "source_required"]);
    const ok = await call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt: route.updatedAt, lineVerified: true, lineSource: "公式サイト" } });
    expect(ok.status).toBe(200);
    expect((await read()).line.coordinates).toHaveLength(2);
  });

  test("an unchecked position is never sent, even for a published place", async () => {
    const { call, login, mem } = setup();
    const cookie = await login(admin);
    const route = (((await (await call("POST", "/admin/routes", { cookie, body: { nameJa: "R" } })).json()) as Json).route) as Json;
    await mem.store.setRoutePublished(admin.id, route.id, new Date(route.updatedAt), true); // the course's own 公開する
    const spot = (((await (await call("POST", `/admin/routes/${route.id}/spots`, { cookie, body: { nameJa: "S", lat: 34.3, lng: 135.1 } })).json()) as Json).spot) as Json;
    // Force a published, unchecked place straight into the store to prove the public view filters on its own.
    const published = await mem.store.setPublished(admin.id, spot.id, true);
    await mem.store.updateSpot(admin.id, spot.id, published!.updatedAt, { positionVerified: false });
    const detail = (await (await call("GET", `/routes/${route.id}`)).json()) as Json;
    expect(detail.spots[0].position).toBeNull();
  });

});

describe("snapping a line to trails", () => {
  const body = { points: [{ lat: 34.25, lng: 135.2 }, { lat: 34.26, lng: 135.21 }] };

  test("an admin gets the line the service found", async () => {
    const seen: unknown[] = [];
    const routing: RoutingService = { snap: async (points) => (seen.push(points), { ok: true, line: [[135.2, 34.25, 10], [135.205, 34.255, 15], [135.21, 34.26, 20]], distanceM: 1500 }) };
    const { call, login } = setup(routing);
    const res = await call("POST", "/admin/route-snap", { cookie: await login(admin), body });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, line: [[135.2, 34.25, 10], [135.205, 34.255, 15], [135.21, 34.26, 20]], distanceM: 1500 });
    expect(seen).toEqual([body.points]);
  });

  test("each refusal of the service has its own status and code", async () => {
    const cases: [Extract<Parameters<typeof JSON.stringify>[0], unknown> & string, number][] = [
      ["routing_unavailable", 503],
      ["routing_no_route", 422],
      ["routing_failed", 502],
    ];
    for (const [reason, status] of cases) {
      const routing = { snap: async () => ({ ok: false as const, reason }) } as RoutingService;
      const { call, login } = setup(routing);
      const res = await call("POST", "/admin/route-snap", { cookie: await login(admin), body });
      expect([res.status, ((await res.json()) as Json).error]).toEqual([status, reason]);
    }
  });

  test("without a key the answer is 'not set up', never a crash", async () => {
    const { call, login } = setup();
    const res = await call("POST", "/admin/route-snap", { cookie: await login(admin), body });
    expect([res.status, ((await res.json()) as Json).error]).toEqual([503, "routing_unavailable"]);
  });

  test("fewer than two points, too many points and positions out of range are refused before the service is asked", async () => {
    let asked = 0;
    const routing: RoutingService = { snap: async () => (asked++, { ok: false, reason: "routing_failed" }) };
    const { call, login } = setup(routing);
    const cookie = await login(admin);
    const point = { lat: 34, lng: 135 };
    for (const points of [[point], [], Array.from({ length: 51 }, () => point), [point, { lat: 95, lng: 135 }], [point, { lat: 34, lng: 200 }]]) {
      const res = await call("POST", "/admin/route-snap", { cookie, body: { points } });
      expect(res.status).toBe(422);
    }
    expect(asked).toBe(0);
  });
});

describe("an admin-only course (a test course on the live site)", () => {
  /** A course switched to admin-only, with one published stamp place on it, and a normal course beside it. */
  async function hiddenCourse() {
    const s = setup();
    const cookie = await s.login(admin);
    const make = async (nameJa: string) => ((await (await s.call("POST", "/admin/routes", { cookie, body: { nameJa } })).json()) as Json).route as Json;
    const route = await make("テスト用コース");
    const open = await make("ふつうのコース");
    const hidden = await s.call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt: route.updatedAt, adminOnly: true } });
    expect(hidden.status).toBe(200);
    // Published itself, so only admin-only hides it (a 下書き course is hidden from admins too).
    await s.mem.store.setRoutePublished(admin.id, route.id, new Date((((await hidden.json()) as Json).route as Json).updatedAt), true);
    let spot = ((await (await s.call("POST", `/admin/routes/${route.id}/spots`, { cookie, body: { nameJa: "試しの経塚", lat: 34.3, lng: 135.1 } })).json()) as Json).spot as Json;
    spot = ((await (await s.call("PATCH", `/admin/spots/${spot.id}`, { cookie, body: { updatedAt: spot.updatedAt, positionVerified: true, positionSource: "テスト", permissionConfirmed: true } })).json()) as Json).spot as Json;
    expect((await s.call("POST", `/admin/spots/${spot.id}/publish`, { cookie })).status).toBe(200);
    return { ...s, cookie, route, open, spot };
  }

  test("signed out or a participant: the course, its place and its status are not there", async () => {
    const { call, login, route, open, spot } = await hiddenCourse();
    for (const cookie of [undefined, await login(alice)]) {
      const list = (await (await call("GET", "/routes", { cookie })).json()) as Json;
      expect(list.routes.map((r: Json) => r.id)).toEqual([open.id]);
      expect((await call("GET", `/routes/${route.id}`, { cookie })).status).toBe(404);
      expect((await call("GET", `/spots/${spot.id}`, { cookie })).status).toBe(404);
      const statuses = (await (await call("GET", "/spots/status", { cookie })).json()) as Json;
      expect(statuses.spots.map((x: Json) => x.id)).not.toContain(spot.id);
    }
  });

  test("an admin sees it all, and that answer is private: never kept by the edge or a shared cache", async () => {
    const { call, cookie, route, open, spot } = await hiddenCourse();
    const list = await call("GET", "/routes", { cookie });
    expect(list.headers.get("cache-control")).toBe("private, no-store");
    const routes = ((await list.json()) as Json).routes as Json[];
    expect(routes.map((r) => r.id).sort()).toEqual([route.id, open.id].sort());
    expect(routes.find((r) => r.id === route.id)?.adminOnly).toBe(true);
    const one = await call("GET", `/routes/${route.id}`, { cookie });
    expect([one.status, one.headers.get("cache-control")]).toEqual([200, "private, no-store"]);
    expect((((await one.json()) as Json).spots as Json[]).map((s) => s.id)).toEqual([spot.id]);
    expect((await call("GET", `/spots/${spot.id}`, { cookie })).status).toBe(200);
    // A visitor right after the admin still gets the public answer, publicly cacheable.
    const after = await call("GET", "/routes");
    expect(after.headers.get("cache-control")).toBe("public, max-age=60");
    expect((((await after.json()) as Json).routes as Json[]).map((r) => r.id)).toEqual([open.id]);
  });

  test("switched back off, everyone sees the course again", async () => {
    const { call, cookie, route } = await hiddenCourse();
    const current = ((await (await call("GET", `/admin/routes/${route.id}`, { cookie })).json()) as Json).route as Json;
    expect((await call("PATCH", `/admin/routes/${route.id}`, { cookie, body: { updatedAt: current.updatedAt, adminOnly: false } })).status).toBe(200);
    expect((await call("GET", `/routes/${route.id}`)).status).toBe(200);
  });
});
