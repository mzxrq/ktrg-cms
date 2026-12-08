import { describe, expect, test } from "bun:test";
import { Elysia } from "elysia";
import { createMemoryAuditWriter } from "../audit/audit-log";
import { createRateLimiter } from "../auth/rate-limit";
import { createMemoryRateLimitStore } from "../auth/rate-limit-memory-store";
import { createMemorySessionStore } from "../auth/session-memory-store";
import { createSessionService } from "../auth/session-service";
import type { AuthUser } from "../auth/user";
import { apiBase } from "../lib/api-errors";
import { checkHomeLayout, isHomeLink, type HomeLayout, type HomeSection } from "./home-layout";
import { createMemorySiteSettingsStore, createSiteSettingsService, publicSettingsRoutes, siteSettingsRoutes } from "./site-settings";

const b = (id: string, hidden = false): HomeSection => ({ kind: "builtin", id: id as never, hidden });
const first = (extra: HomeSection[] = []): HomeSection[] => [b("journey"), b("notices"), ...extra, b("courses"), b("film"), b("start"), b("blog"), b("official"), b("tourism"), b("before")];
const member = (): HomeSection[] => [b("walk"), b("courses"), b("story"), b("film"), b("official"), b("tourism"), b("before")];
const text = (id: string, hidden = false) => ({ kind: "text" as const, id, hidden, heading: "見出し", body: "本文" });
const layout = (extra: HomeSection[] = []): HomeLayout => ({ first: { ja: first(extra) }, member: { ja: member() } });

describe("home layout rules", () => {
  test("a whole layout passes; hiding or dropping a locked section is refused", () => {
    expect(checkHomeLayout(layout([text("a")]))).toBeNull();
    expect(checkHomeLayout({ first: { ja: first().map((s) => (s.id === "notices" ? b("notices", true) : s)) } })).toBe("home_section_locked");
    expect(checkHomeLayout({ first: { en: first().filter((s) => s.id !== "before") } })).toBe("home_section_locked");
    expect(checkHomeLayout({ member: { ja: member().map((s) => (s.id === "walk" ? b("walk", true) : s)) } })).toBe("home_section_locked");
  });

  test("a section of the other audience, or one twice, is refused", () => {
    expect(checkHomeLayout({ first: { ja: [...first(), b("walk")] } })).toBe("validation_failed");
    expect(checkHomeLayout(layout([text("a"), text("a")]))).toBe("validation_failed");
  });

  test("addresses: http(s) or a path on this site only; a photo must come from an allowed host", () => {
    for (const ok of ["https://example.com/a", "http://example.com", "/routes/1"]) expect(isHomeLink(ok)).toBe(true);
    for (const bad of ["javascript:alert(1)", "//evil.example", "data:text/html,x", "ftp://x.example", "routes", "/a\\b", "/" + "x".repeat(500)]) expect(isHomeLink(bad)).toBe(false);
    const photo = (photoUrl: string, url: string): HomeSection => ({ kind: "photo", id: "p", hidden: false, photoUrl, caption: "", url, buttonText: "" });
    expect(checkHomeLayout(layout([photo("https://img.example/a.jpg", "/routes")]))).toBeNull();
    expect(checkHomeLayout(layout([photo("https://img.example/a.jpg", "javascript:x")]))).toBe("validation_failed");
    expect(checkHomeLayout(layout([photo("http://img.example/a.jpg", "")]))).toBe("invalid_photo_url");
    expect(checkHomeLayout(layout([photo("https://other.example/a.jpg", "")]), ["img.example"])).toBe("invalid_photo_url");
  });
});

describe("home layout endpoints", () => {
  const user = (role: AuthUser["role"], n: number): AuthUser => ({ id: `${n}${n}${n}${n}${n}${n}${n}${n}-1111-4111-8111-111111111111`, email: `${role}@example.com`, role, locale: "ja" });
  const people = { admin: user("admin", 1), editor: user("editor", 2), participant: user("participant", 3) };

  async function setup() {
    const users = new Map(Object.values(people).map((u) => [u.id, { ...u }]));
    const session = createSessionService({ store: createMemorySessionStore(users).store });
    const audit = createMemoryAuditWriter();
    const siteSettings = createSiteSettingsService({ store: createMemorySiteSettingsStore(audit.writer) });
    const rateLimit = createRateLimiter({ store: createMemoryRateLimitStore().store, secret: "m".repeat(32) });
    const services = { session, rateLimit, audit: audit.writer, siteSettings };
    const app = new Elysia({ prefix: "/api/v1" }).use(apiBase()).use(siteSettingsRoutes(() => services, { secureCookies: false })).use(publicSettingsRoutes(() => siteSettings));
    const cookies = Object.fromEntries(await Promise.all(Object.entries(people).map(async ([role, u]) => [role, `session=${(await session.create(users.get(u.id)!)).token}`])));
    const call = async (as: keyof typeof people | null, method: string, path: string, body?: unknown) => {
      const headers: Record<string, string> = { "content-type": "application/json", ...(as ? { cookie: cookies[as]! } : {}) };
      const res = await app.handle(new Request(`http://localhost/api/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }));
      return { status: res.status, body: (await res.json()) as Record<string, any> }; // eslint-disable-line -- test helper
    };
    return { call, audit };
  }

  test("only an admin writes it: not an editor, a participant or a stranger; nothing is saved by the refused", async () => {
    const { call, audit } = await setup();
    expect((await call("editor", "PUT", "/admin/settings/home-layout", layout())).status).toBe(403);
    expect((await call("participant", "PUT", "/admin/settings/home-layout", layout())).status).toBe(403);
    expect((await call(null, "PUT", "/admin/settings/home-layout", layout())).status).toBe(401);
    expect((await call("editor", "GET", "/admin/settings")).status).toBe(403);
    expect(audit.rows).toHaveLength(0);
    expect((await call("admin", "PUT", "/admin/settings/home-layout", layout())).status).toBe(200);
    // Audited by setting only, never the words.
    expect(audit.rows.map((r) => r.targetId)).toEqual(["00000000-0000-4000-8000-000000000009"]);
    expect(JSON.stringify(audit.rows)).not.toContain("本文");
  });

  test("a locked section hidden or dropped answers home_section_locked and saves nothing", async () => {
    const { call } = await setup();
    const hidden = { first: { ja: first().map((s) => (s.id === "before" ? b("before", true) : s)) } };
    expect(await call("admin", "PUT", "/admin/settings/home-layout", hidden)).toMatchObject({ status: 400, body: { ok: false, error: "home_section_locked" } });
    expect((await call("admin", "PUT", "/admin/settings/home-layout", { first: { ja: first().filter((s) => s.id !== "notices") } })).body.error).toBe("home_section_locked");
    expect((await call(null, "GET", "/settings")).body.homeLayout).toBeNull();
  });

  test("unknown keys, too many sections, long text, bad ids and bad addresses are refused", async () => {
    const { call } = await setup();
    const put = (body: unknown) => call("admin", "PUT", "/admin/settings/home-layout", body);
    expect((await put({ ...layout(), extra: 1 })).status).toBe(422);
    expect((await put({ first: { fr2: first() } })).status).toBe(422);
    expect((await put({ first: { ja: [{ ...b("journey"), color: "red" }] } })).status).toBe(422);
    expect((await put({ first: { ja: [b("nope")] } })).status).toBe(422);
    expect((await put(layout(Array.from({ length: 30 }, (_, i) => text(`t${i}`))))).status).toBe(422);
    expect((await put(layout([{ ...text("a"), body: "x".repeat(4001) }]))).status).toBe(422);
    expect((await put(layout([text("A B")]))).status).toBe(422);
    expect((await put(layout([{ kind: "photo", id: "p", hidden: false, photoUrl: "", caption: "", url: "javascript:alert(1)", buttonText: "" }]))).body.error).toBe("validation_failed");
    expect((await put(layout([{ kind: "posts", id: "q", hidden: false, postIds: ["not-a-uuid"] }]))).status).toBe(422);
  });

  test("an added block of each kind is accepted", async () => {
    const { call } = await setup();
    const blocks: HomeSection[] = [text("a"), { kind: "photo", id: "p", hidden: false, photoUrl: "https://img.example/a.jpg", caption: "c", url: "/routes", buttonText: "go" }, { kind: "posts", id: "q", hidden: false, postIds: ["11111111-1111-4111-8111-111111111111"] }];
    expect((await call("admin", "PUT", "/admin/settings/home-layout", layout(blocks))).status).toBe(200);
  });

  test("visitors get the saved layout without the hidden sections; with nothing saved they get null (today's order)", async () => {
    const { call } = await setup();
    expect((await call(null, "GET", "/settings")).body.homeLayout).toBeNull();
    const l = layout([text("a", true), text("b")]);
    l.first!.ja = l.first!.ja!.map((s) => (s.id === "tourism" ? b("tourism", true) : s));
    expect((await call("admin", "PUT", "/admin/settings/home-layout", l)).status).toBe(200);
    const seen = ((await call(null, "GET", "/settings")).body.homeLayout as HomeLayout).first!.ja!.map((s) => s.id);
    expect(seen).not.toContain("a");
    expect(seen).not.toContain("tourism");
    expect(seen).toContain("b");
    // The admin still reads it whole, with its version.
    const admin = (await call("admin", "GET", "/admin/settings")).body;
    expect(admin.homeLayout.first.ja.map((s: HomeSection) => s.id)).toContain("a");
    expect(typeof admin.versions.homeLayout).toBe("string");
  });

  test("two admins: the second save over the version both read is refused", async () => {
    const { call } = await setup();
    expect((await call("admin", "PUT", "/admin/settings/home-layout?updatedAt=", layout())).status).toBe(200);
    expect((await call("admin", "PUT", "/admin/settings/home-layout?updatedAt=", layout())).body.error).toBe("conflict");
  });
});
