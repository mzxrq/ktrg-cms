import { describe, expect, test } from "bun:test";
import { Elysia } from "elysia";
import { createMemoryAuditWriter } from "../audit/audit-log";
import type { AuthUser } from "../auth/user";
import { createRateLimiter } from "../auth/rate-limit";
import { createMemoryRateLimitStore } from "../auth/rate-limit-memory-store";
import { createMemorySessionStore } from "../auth/session-memory-store";
import { createSessionService } from "../auth/session-service";
import type { MailMessage } from "../lib/mailer";
import { createMemoryMeStore } from "./me-memory-store";
import { meRoutes } from "./me-routes";
import { createMeService } from "./me-service";

const alice: AuthUser = { id: "11111111-1111-4111-8111-111111111111", email: "alice@example.com", role: "participant", locale: "ja" };
const bob: AuthUser = { id: "22222222-2222-4222-8222-222222222222", email: "bob@example.com", role: "participant", locale: "en" };

type MeBody = {
  ok: true;
  me: {
    id: string;
    email: string | null;
    role: string;
    locale: string;
    displayName: string | null;
    origin: string | null;
    originPlace: string | null;
    ageRange: string | null;
    gender: string | null;
    preferences: { size: string; mergeStops: boolean; placesOnMap: boolean; setupDone: boolean; updatedAt: number } | null;
    bookmarks: string[];
    deletionRequestedAt: string | null;
    deletionDueAt: string | null;
    publicId: string;
    createdAt: string;
  };
};

function setup() {
  const users = new Map<string, AuthUser>([
    [alice.id, { ...alice }],
    [bob.id, { ...bob }],
  ]);
  const session = createSessionService({ store: createMemorySessionStore(users).store });
  const mem = createMemoryMeStore(users);
  const sent: MailMessage[] = [];
  const me = createMeService({
    store: mem.store,
    mailer: {
      async send(m) {
        sent.push(m);
      },
    },
  });
  const rateLimit = createRateLimiter({ store: createMemoryRateLimitStore().store, secret: "m".repeat(32) });
  const app = new Elysia({ prefix: "/api/v1" }).use(meRoutes(() => ({ me, session, rateLimit, audit: createMemoryAuditWriter().writer }), { secureCookies: false }));

  const call = (method: string, path: string, cookie?: string, body?: unknown) =>
    app.handle(
      new Request(`http://localhost/api/v1/me${path}`, {
        method,
        headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(cookie ? { cookie } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
  const login = async (user: AuthUser) => `session=${(await session.create(users.get(user.id)!)).token}`;
  return { call, login, users, sent, audit: mem.audit, session, extras: mem.extras };
}

describe("every /me route needs a login", () => {
  test("401 without a session", async () => {
    const { call } = setup();
    for (const [method, path, body] of [
      ["GET", "", undefined],
      ["PATCH", "", { locale: "en" }],
      ["DELETE", "", undefined],
      ["POST", "/deletion/cancel", undefined],
      ["POST", "/deletion/appeal", { message: "x" }],
    ] as const) {
      const res = await call(method, path, undefined, body);
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ ok: false, error: "unauthenticated" });
    }
  });
});

describe("GET /me", () => {
  test("returns the caller's own profile, and only theirs", async () => {
    const { call, login } = setup();
    const res = await call("GET", "", await login(alice));
    expect(res.status).toBe(200);
    const body = (await res.json()) as MeBody;
    expect(body.me).toMatchObject({
      id: alice.id,
      email: "alice@example.com",
      role: "participant",
      locale: "ja",
      displayName: null,
      deletionRequestedAt: null,
    });
    expect(new Date(body.me.createdAt).toString()).not.toBe("Invalid Date");
    expect(((await (await call("GET", "", await login(bob))).json()) as MeBody).me.id).toBe(bob.id);
  });
});

describe("PATCH /me", () => {
  test("changes the language and display name, and returns the new profile", async () => {
    const { call, login } = setup();
    const cookie = await login(alice);
    const res = await call("PATCH", "", cookie, { locale: "en", displayName: "  Alice  " });
    expect(res.status).toBe(200);
    expect(((await res.json()) as MeBody).me).toMatchObject({ locale: "en", displayName: "Alice" });
    expect(((await (await call("GET", "", cookie)).json()) as MeBody).me).toMatchObject({ locale: "en", displayName: "Alice" });
  });

  test("saving the profile is limited: 30 in 15 minutes, then 429", async () => {
    const { call, login } = setup();
    const cookie = await login(alice);
    for (let i = 0; i < 30; i++) expect((await call("PATCH", "", cookie, { displayName: `a${i}` })).status).toBe(200);
    expect((await call("PATCH", "", cookie, { displayName: "late" })).status).toBe(429);
  });

  test("the new language is what the session reports straight away", async () => {
    const { call, login, session } = setup();
    const cookie = await login(alice);
    await call("PATCH", "", cookie, { locale: "en" });
    expect((await session.authenticate(cookie.slice("session=".length)))!.user.locale).toBe("en");
  });

  test("one field at a time leaves the other alone; null clears the name", async () => {
    const { call, login } = setup();
    const cookie = await login(alice);
    await call("PATCH", "", cookie, { displayName: "Alice" });
    expect(((await (await call("PATCH", "", cookie, { locale: "en" })).json()) as MeBody).me.displayName).toBe("Alice");
    expect(((await (await call("PATCH", "", cookie, { displayName: null })).json()) as MeBody).me.displayName).toBeNull();
  });

  test("a name that is too long or hides characters: 400, nothing changes", async () => {
    const { call, login } = setup();
    const cookie = await login(alice);
    for (const displayName of ["x".repeat(41), "evil‮txt.exe"]) {
      const res = await call("PATCH", "", cookie, { locale: "en", displayName });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error: "invalid_display_name" });
    }
    expect(((await (await call("GET", "", cookie)).json()) as MeBody).me.locale).toBe("ja");
  });

  test("email and role cannot be changed here: alone they are 422, next to a real field they are dropped", async () => {
    const { call, login } = setup();
    const cookie = await login(alice);
    for (const body of [{ email: "evil@example.com" }, { role: "admin" }, { locale: "fr" }, {}]) {
      expect((await call("PATCH", "", cookie, body)).status).toBe(422);
    }
    // Elysia strips unknown fields when valid ones are present: the role is never applied.
    const res = await call("PATCH", "", cookie, { locale: "en", role: "admin", email: "evil@example.com" });
    expect(res.status).toBe(200);
    expect(((await (await call("GET", "", cookie)).json()) as MeBody).me).toMatchObject({
      email: "alice@example.com",
      role: "participant",
      locale: "en",
    });
  });
});

describe("PATCH /me: where you come from", () => {
  test("a prefecture or country is saved, and the plain answer follows it", async () => {
    const t = setup();
    const cookie = await t.login(alice);
    const me = async (body: object) => ((await (await t.call("PATCH", "", cookie, body)).json()) as MeBody).me;
    expect(await me({ originPlace: "JP-30" })).toMatchObject({ origin: "wakayama", originPlace: "JP-30" });
    expect(await me({ originPlace: "JP-13" })).toMatchObject({ origin: "other_japan", originPlace: "JP-13" });
    expect(await me({ originPlace: "TH" })).toMatchObject({ origin: "overseas", originPlace: "TH" });
    expect(await me({ origin: "other_japan", originPlace: null })).toMatchObject({ origin: "other_japan", originPlace: null });
    await me({ originPlace: "TH" });
    expect(await me({ origin: "nara" })).toMatchObject({ origin: "nara", originPlace: null });
  });

  test("anything that is not a prefecture or a country other than Japan is refused", async () => {
    const t = setup();
    const cookie = await t.login(alice);
    for (const originPlace of ["JP", "JP-48", "JP-00", "th", "THA", "<b>"]) expect((await t.call("PATCH", "", cookie, { originPlace })).status).toBe(422);
  });

  test("can be set, changed and cleared, and only for yourself", async () => {
    const t = setup();
    const cookie = await t.login(alice);
    const set = await t.call("PATCH", "", cookie, { origin: "nara" });
    expect(((await set.json()) as MeBody).me.origin).toBe("nara");
    expect(((await (await t.call("PATCH", "", cookie, { origin: "overseas", displayName: "Hana" })).json()) as MeBody).me).toMatchObject({ origin: "overseas", displayName: "Hana" });
    expect(((await (await t.call("PATCH", "", cookie, { origin: null })).json()) as MeBody).me.origin).toBeNull();

    await t.call("PATCH", "", cookie, { origin: "osaka" });
    expect(((await (await t.call("GET", "", await t.login(bob))).json()) as MeBody).me.origin).toBeNull();
  });

  test("an unknown place is rejected (422) and changes nothing", async () => {
    const t = setup();
    const cookie = await t.login(alice);
    expect((await t.call("PATCH", "", cookie, { origin: "mars" })).status).toBe(422);
    expect(((await (await t.call("GET", "", cookie)).json()) as MeBody).me.origin).toBeNull();
  });
});

describe("PATCH /me: age range and gender", () => {
  test("can be set, changed (including the answer 'unspecified') and cleared, only for yourself", async () => {
    const t = setup();
    const cookie = await t.login(alice);
    const first = (await (await t.call("GET", "", cookie)).json()) as MeBody;
    expect(first.me).toMatchObject({ ageRange: null, gender: null });
    const set = (await (await t.call("PATCH", "", cookie, { ageRange: "60s", gender: "unspecified" })).json()) as MeBody;
    expect(set.me).toMatchObject({ ageRange: "60s", gender: "unspecified" });
    expect(((await (await t.call("PATCH", "", cookie, { gender: "female" })).json()) as MeBody).me).toMatchObject({ ageRange: "60s", gender: "female" });
    expect(((await (await t.call("PATCH", "", cookie, { ageRange: null, gender: null })).json()) as MeBody).me).toMatchObject({ ageRange: null, gender: null });

    await t.call("PATCH", "", cookie, { ageRange: "20s" });
    expect(((await (await t.call("GET", "", await t.login(bob))).json()) as MeBody).me.ageRange).toBeNull();
  });

  test("values outside the lists are rejected (422) and change nothing", async () => {
    const t = setup();
    const cookie = await t.login(alice);
    expect((await t.call("PATCH", "", cookie, { ageRange: "teens" })).status).toBe(422);
    expect((await t.call("PATCH", "", cookie, { gender: "robot" })).status).toBe(422);
    expect(((await (await t.call("GET", "", cookie)).json()) as MeBody).me).toMatchObject({ ageRange: null, gender: null });
  });
});

describe("bookmarks", () => {
  const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

  test("none until set; saved as a whole, without repeats; the caller's own", async () => {
    const t = setup();
    const cookie = await t.login(alice);
    expect(((await (await t.call("GET", "", cookie)).json()) as MeBody).me.bookmarks).toEqual([]);
    const saved = await t.call("PATCH", "", cookie, { bookmarks: [A, B, A] });
    expect(((await saved.json()) as MeBody).me.bookmarks).toEqual([A, B]);
    expect(((await (await t.call("GET", "", await t.login(bob))).json()) as MeBody).me.bookmarks).toEqual([]);
    expect((await t.call("PATCH", "", cookie, { bookmarks: ["not-an-id"] })).status).toBe(422);
  });
});

describe("preferences", () => {
  const prefs = { size: "large", mergeStops: false, placesOnMap: true, setupDone: true, updatedAt: 1760000000000 };

  test("none until set, then saved as a whole and returned", async () => {
    const t = setup();
    const cookie = await t.login(alice);
    expect(((await (await t.call("GET", "", cookie)).json()) as MeBody).me.preferences).toBeNull();

    const saved = await t.call("PATCH", "", cookie, { preferences: prefs });
    expect(saved.status).toBe(200);
    expect(((await saved.json()) as MeBody).me.preferences).toEqual(prefs);
    expect(((await (await t.call("GET", "", cookie)).json()) as MeBody).me.preferences).toEqual(prefs);

    // Saved again, they are replaced, not merged.
    const again = { size: "xlarge", mergeStops: true, placesOnMap: false, setupDone: true, updatedAt: 1760000100000 };
    await t.call("PATCH", "", cookie, { preferences: again });
    expect(((await (await t.call("GET", "", cookie)).json()) as MeBody).me.preferences).toEqual(again);
  });

  test("they are the caller's own: another account does not see them", async () => {
    const t = setup();
    await t.call("PATCH", "", await t.login(alice), { preferences: prefs });
    expect(((await (await t.call("GET", "", await t.login(bob))).json()) as MeBody).me.preferences).toBeNull();
  });

  test("unknown sizes, missing fields and wrong types are rejected (422) and change nothing", async () => {
    const t = setup();
    const cookie = await t.login(alice);
    for (const bad of [
      { ...prefs, size: "huge" },
      { size: "large", mergeStops: false },
      { ...prefs, mergeStops: "yes" },
      { size: "large", mergeStops: false, placesOnMap: true, setupDone: true }, // no updatedAt
      { ...prefs, updatedAt: -1 },
      { ...prefs, updatedAt: 1.5 },
      { ...prefs, updatedAt: "2026-10-16" },
      { ...prefs, updatedAt: 9999999999999999 },
    ]) {
      expect((await t.call("PATCH", "", cookie, { preferences: bad })).status).toBe(422);
    }
    expect(((await (await t.call("GET", "", cookie)).json()) as MeBody).me.preferences).toBeNull();
  });

  test("a field that is not a preference is dropped, never stored", async () => {
    const t = setup();
    const cookie = await t.login(alice);
    const res = await t.call("PATCH", "", cookie, { preferences: { ...prefs, role: "admin" } });
    expect(res.status).toBe(200);
    expect(((await res.json()) as MeBody).me.preferences).toEqual(prefs);
  });

  test("they can be saved together with the language", async () => {
    const t = setup();
    const cookie = await t.login(alice);
    const res = await t.call("PATCH", "", cookie, { locale: "en", preferences: prefs });
    const me = ((await res.json()) as MeBody).me;
    expect(me.locale).toBe("en");
    expect(me.preferences).toEqual(prefs);
  });
});

describe("a deletion an admin asked for", () => {
  function scheduled() {
    const s = setup();
    // What the admin's request leaves on the account.
    const asked = async () => {
      const cookie = await s.login(alice);
      await s.call("DELETE", "", cookie);
      s.extras.get(alice.id)!.deletionByAdmin = true;
      return cookie;
    };
    return { ...s, asked };
  }

  test("the owner cannot cancel it, and it stays pending", async () => {
    const { call, asked } = scheduled();
    const cookie = await asked();
    const res = await call("POST", "/deletion/cancel", cookie);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ ok: false, error: "deletion_by_admin" });
    expect(((await (await call("GET", "", cookie)).json()) as MeBody).me.deletionRequestedAt).not.toBeNull();
  });

  test("the owner can appeal and rewrite it; the audit row never holds the words", async () => {
    const { call, asked, audit } = scheduled();
    const cookie = await asked();
    expect((await call("POST", "/deletion/appeal", cookie, { message: "  first  " })).status).toBe(200);
    const res = await call("POST", "/deletion/appeal", cookie, { message: "second" });
    expect(((await res.json()) as { me: { deletionAppeal: string } }).me.deletionAppeal).toBe("second");
    expect(audit.filter((r) => r.action === "user.deletion_appeal")).toHaveLength(2);
    expect(JSON.stringify(audit)).not.toContain("second");
  });

  test("an empty or oversized appeal is refused", async () => {
    const { call, asked } = scheduled();
    const cookie = await asked();
    expect((await call("POST", "/deletion/appeal", cookie, { message: "   " })).status).toBe(422);
    expect((await call("POST", "/deletion/appeal", cookie, { message: "x".repeat(1001) })).status).toBe(422);
  });

  test("no appeal with none pending or for one's own request, which stays theirs to cancel", async () => {
    const { call, login } = setup();
    const a = await login(alice);
    expect((await call("POST", "/deletion/appeal", a, { message: "x" })).status).toBe(409);
    await call("DELETE", "", a);
    expect((await call("POST", "/deletion/appeal", a, { message: "x" })).status).toBe(409);
    expect((await call("POST", "/deletion/cancel", a)).status).toBe(200);
  });

  test("user B's appeal cannot reach user A's account", async () => {
    const { call, asked, login, extras } = scheduled();
    await asked();
    expect((await call("POST", "/deletion/appeal", await login(bob), { message: "x" })).status).toBe(409);
    expect(extras.get(alice.id)!.deletionAppeal).toBeNull();
  });
});

describe("DELETE /me (deletion request) and POST /me/deletion/cancel", () => {
  test("DELETE records a request (202), emails the owner and audits it; nothing is deleted", async () => {
    const { call, login, users, sent, audit } = setup();
    const cookie = await login(alice);
    const res = await call("DELETE", "", cookie);

    expect(res.status).toBe(202);
    const { me } = (await res.json()) as MeBody;
    expect(me.deletionRequestedAt).not.toBeNull();
    expect(me.deletionDueAt).not.toBeNull();
    expect(users.has(alice.id)).toBe(true);
    expect((await call("GET", "", cookie)).status).toBe(200); // still logged in, still there
    expect(sent.map((m) => m.subject)).toEqual(["【葛城修験】アカウントの削除申請を受け付けました"]);
    expect(audit).toEqual([{ actorUserId: alice.id, action: "user.deletion_request", targetType: "user", targetId: alice.id }]);
  });

  test("asking twice keeps the first time and sends one email", async () => {
    const { call, login, sent, audit } = setup();
    const cookie = await login(alice);
    const first = ((await (await call("DELETE", "", cookie)).json()) as MeBody).me.deletionRequestedAt;
    const again = await call("DELETE", "", cookie);
    expect(again.status).toBe(202);
    expect(((await again.json()) as MeBody).me.deletionRequestedAt).toBe(first);
    expect(sent).toHaveLength(1);
    expect(audit).toHaveLength(1);
  });

  test("cancel clears the request", async () => {
    const { call, login, audit } = setup();
    const cookie = await login(alice);
    await call("DELETE", "", cookie);
    const res = await call("POST", "/deletion/cancel", cookie);
    expect(res.status).toBe(200);
    expect(((await res.json()) as MeBody).me.deletionRequestedAt).toBeNull();
    expect(audit.map((r) => r.action)).toEqual(["user.deletion_request", "user.deletion_cancel"]);
  });

  test("one account's request does not touch another's", async () => {
    const { call, login } = setup();
    await call("DELETE", "", await login(alice));
    expect(((await (await call("GET", "", await login(bob))).json()) as MeBody).me.deletionRequestedAt).toBeNull();
  });

  test("a request/cancel loop is capped, so it cannot flood the owner's inbox: 429", async () => {
    const { call, login, sent } = setup();
    const cookie = await login(alice);
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      statuses.push((await call("DELETE", "", cookie)).status);
      statuses.push((await call("POST", "/deletion/cancel", cookie)).status);
    }
    expect(statuses).toEqual([202, 200, 202, 200, 202, 429, 429, 429]);
    expect(sent).toHaveLength(3);
  });
});

describe("how they found the rally", () => {
  test("none until answered; saved, changed and cleared by the caller only", async () => {
    const t = setup();
    const cookie = await t.login(alice);
    expect(((await (await t.call("GET", "", cookie)).json()) as { me: { foundVia: string | null } }).me.foundVia).toBeNull();
    const saved = await t.call("PATCH", "", cookie, { foundVia: "qr_or_sign" });
    expect(((await saved.json()) as { me: { foundVia: string | null } }).me.foundVia).toBe("qr_or_sign");
    expect(((await (await t.call("GET", "", await t.login(bob))).json()) as { me: { foundVia: string | null } }).me.foundVia).toBeNull();
    expect((await t.call("PATCH", "", cookie, { foundVia: "somewhere" })).status).toBe(422);
    const cleared = await t.call("PATCH", "", cookie, { foundVia: null });
    expect(((await cleared.json()) as { me: { foundVia: string | null } }).me.foundVia).toBeNull();
  });
});
