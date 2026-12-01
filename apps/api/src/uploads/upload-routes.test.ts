import { createMemoryPhotoDetailsStore } from "./photo-details";
import { describe, expect, test } from "bun:test";
import { Elysia } from "elysia";
import { createMemoryAuditWriter } from "../audit/audit-log";
import { createRateLimiter } from "../auth/rate-limit";
import { createMemoryRateLimitStore } from "../auth/rate-limit-memory-store";
import { createMemorySessionStore } from "../auth/session-memory-store";
import { createSessionService } from "../auth/session-service";
import type { AuthUser } from "../auth/user";
import { apiBase } from "../lib/api-errors";
import { directUploadRoutes, subtitleRoutes, uploadRoutes } from "./upload-routes";
import { createUploadService } from "./upload-service";
import { createDiskStorage, createMemoryStorage } from "./upload-storage";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const admin: AuthUser = { id: "11111111-1111-4111-8111-111111111111", email: "admin@example.com", role: "admin", locale: "ja" };
const alice: AuthUser = { id: "22222222-2222-4222-8222-222222222222", email: "alice@example.com", role: "participant", locale: "ja" };
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

function setup(opts: { storage?: boolean; fetcher?: typeof fetch } = {}) {
  const users = new Map<string, AuthUser>([[admin.id, { ...admin }], [alice.id, { ...alice }]]);
  const session = createSessionService({ store: createMemorySessionStore(users).store });
  const audit = createMemoryAuditWriter();
  const mem = createMemoryStorage();
  const quiet = () => {}; // the storage-failure test logs on purpose
  const uploads = createUploadService(
    opts.storage === false ? { log: quiet } : { storage: mem.storage, publicBaseUrl: "https://photos.example.com", log: quiet, ...(opts.fetcher ? { fetcher: opts.fetcher } : {}) },
  );
  const rateLimit = createRateLimiter({ store: createMemoryRateLimitStore().store, secret: "m".repeat(32) });
  const details = createMemoryPhotoDetailsStore();
  const services = { session, rateLimit, audit: audit.writer, uploads, photoDetails: details.store };
  const app = new Elysia({ prefix: "/api/v1" }).use(apiBase()).use(uploadRoutes(() => services, { secureCookies: false })).use(subtitleRoutes(() => services, { secureCookies: false }));
  const upload = (file: Blob | null, cookie?: string) => {
    const form = new FormData();
    if (file) form.set("file", file);
    return app.handle(
      new Request("http://localhost/api/v1/admin/uploads", { method: "POST", body: form, headers: cookie ? { cookie } : {} }),
    );
  };
  const video = (body: unknown, cookie?: string) =>
    app.handle(
      new Request("http://localhost/api/v1/admin/uploads/video", {
        method: "POST",
        body: JSON.stringify(body),
        headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      }),
    );
  const library = (cookie?: string) =>
    app.handle(new Request("http://localhost/api/v1/admin/uploads", { headers: cookie ? { cookie } : {} }));
  const login = async (u: AuthUser) => `session=${(await session.create(users.get(u.id)!)).token}`;
  return { app, upload, video, library, login, audit, mem, details };
}

describe("POST /admin/uploads", () => {
  test("an admin uploads a photo: 201, its public address, and one audit row (ids only)", async () => {
    const s = setup();
    const res = await s.upload(new File([JPEG], "photo.jpg"), await s.login(admin));
    expect(res.status).toBe(201);
    const body = (await res.json()) as { ok: true; upload: { id: string; url: string; contentType: string } };
    expect(body.ok).toBe(true);
    expect(body.upload.url).toMatch(/^https:\/\/photos\.example\.com\/photos\/photo-[a-z2-9]{6}\.jpg$/);
    expect(s.mem.files.size).toBe(1);
    expect(s.audit.rows).toMatchObject([{ actorUserId: admin.id, action: "upload.create", targetId: body.upload.id }]);
  });

  test("signed out: 401; a participant: 403; nothing is stored", async () => {
    const s = setup();
    expect((await s.upload(new File([JPEG], "a.jpg"))).status).toBe(401);
    const res = await s.upload(new File([JPEG], "a.jpg"), await s.login(alice));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ ok: false, error: "forbidden" });
    expect(s.mem.files.size).toBe(0);
    expect(s.audit.rows).toHaveLength(0);
  });

  test("not an image: 400 invalid_file, not stored, not audited", async () => {
    const s = setup();
    const res = await s.upload(new File(["<svg/>"], "a.jpg", { type: "image/jpeg" }), await s.login(admin));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: "invalid_file" });
    expect(s.mem.files.size).toBe(0);
    expect(s.audit.rows).toHaveLength(0);
  });

  test("no file in the form: 422", async () => {
    const s = setup();
    expect((await s.upload(null, await s.login(admin))).status).toBe(422);
  });

  test("storage not set up, or failing: 503 uploads_unavailable", async () => {
    const off = setup({ storage: false });
    const res = await off.upload(new File([JPEG], "a.jpg"), await off.login(admin));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, error: "uploads_unavailable" });

    const s = setup();
    s.mem.state.fail = true;
    expect((await s.upload(new File([JPEG], "a.jpg"), await s.login(admin))).status).toBe(503);
    expect(s.audit.rows).toHaveLength(0);
  });
});

describe("GET /admin/uploads (the photo library)", () => {
  test("an admin sees every uploaded photo with its public address, newest first", async () => {
    const s = setup();
    const cookie = await s.login(admin);
    await s.upload(new File([JPEG], "old.jpg"), cookie);
    await s.upload(new File([JPEG], "new.jpg"), cookie);
    s.mem.files.get([...s.mem.files.keys()][0]!)!.lastModified = new Date("2020-01-01");
    const res = await s.library(cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: true; photos: { key: string; url: string; size: number; uploadedAt: string }[] };
    expect(body.photos).toHaveLength(2);
    expect(body.photos[0]!.url).toMatch(/^https:\/\/photos\.example\.com\/photos\/new-[a-z2-9]{6}\.jpg$/);
    expect(body.photos[1]!.key).toMatch(/^photos\/old-/);
  });

  test("with more photos than the list shows, the newest are kept, not the first by name", async () => {
    const s = setup();
    const cookie = await s.login(admin);
    for (let i = 0; i < 1100; i++) s.mem.files.set(`photos/a-${String(i).padStart(4, "0")}.jpg`, { body: JPEG, contentType: "image/jpeg", lastModified: new Date(2020, 0, 1, 0, 0, i) });
    s.mem.files.set("photos/zzz-newest.jpg", { body: JPEG, contentType: "image/jpeg", lastModified: new Date(2026, 0, 1) });
    const body = (await (await s.library(cookie)).json()) as { photos: { key: string }[] };
    expect(body.photos).toHaveLength(1000);
    expect(body.photos[0]!.key).toBe("photos/zzz-newest.jpg");
  });

  test("signed out: 401; a participant: 403", async () => {
    const s = setup();
    expect((await s.library()).status).toBe(401);
    expect((await s.library(await s.login(alice))).status).toBe(403);
  });
});

describe("PUT /admin/uploads/details (a photo's own details)", () => {
  const put = (s: ReturnType<typeof setup>, body: unknown, cookie?: string) =>
    s.app.handle(new Request("http://localhost/api/v1/admin/uploads/details", { method: "PUT", body: JSON.stringify(body), headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) } }));
  const fields = { credit: "葛城修験協議会", sourceUrl: null, nameJa: "大福山の経塚", nameEn: "  " };

  test("saved details come back with the photo in the library (a blank is no value)", async () => {
    const s = setup();
    const cookie = await s.login(admin);
    await s.upload(new File([JPEG], "mound.jpg"), cookie);
    const [photo] = ((await (await s.library(cookie)).json()) as { photos: { url: string; details: unknown }[] }).photos;
    expect(photo!.details).toBeNull();
    const res = await put(s, { url: photo!.url, ...fields }, cookie);
    expect(res.status).toBe(200);
    const [again] = ((await (await s.library(cookie)).json()) as { photos: { details: unknown }[] }).photos;
    expect(again!.details).toEqual({ credit: "葛城修験協議会", sourceUrl: null, nameJa: "大福山の経塚", nameEn: null });
  });

  test("only an https address; signed out 401, a participant 403", async () => {
    const s = setup();
    expect((await put(s, { url: "http://photos.example.com/p.jpg", ...fields }, await s.login(admin))).status).toBe(422);
    expect((await put(s, { url: "https://photos.example.com/p.jpg", ...fields })).status).toBe(401);
    expect((await put(s, { url: "https://photos.example.com/p.jpg", ...fields }, await s.login(alice))).status).toBe(403);
    expect(s.details.rows.size).toBe(0);
  });

  test("storage not set up, or failing: 503 uploads_unavailable", async () => {
    const off = setup({ storage: false });
    expect((await off.library(await off.login(admin))).status).toBe(503);
    const s = setup();
    s.mem.state.fail = true;
    expect((await s.library(await s.login(admin))).status).toBe(503);
  });
});

describe("POST /admin/uploads/video", () => {
  const MB = 1024 * 1024;
  test("an admin gets a signed address and the public link; one audit row", async () => {
    const s = setup();
    const res = await s.video({ name: "walk.mp4", contentType: "video/mp4", size: 150 * MB }, await s.login(admin));
    expect(res.status).toBe(201);
    const body = (await res.json()) as { ok: true; upload: { id: string; url: string; uploadUrl: string } };
    expect(body.upload.url).toMatch(/^https:\/\/photos\.example\.com\/videos\/walk-[a-z2-9]{6}\.mp4$/);
    expect(body.upload.uploadUrl).toContain("videos/walk-");
    expect(s.audit.rows).toMatchObject([{ actorUserId: admin.id, action: "upload.create", targetId: body.upload.id }]);
  });

  test("not a video type, or too big: refused", async () => {
    const s = setup();
    const cookie = await s.login(admin);
    expect((await s.video({ name: "a.mov", contentType: "video/quicktime", size: 10 * MB }, cookie)).status).toBe(400);
    expect((await s.video({ name: "a.mp4", contentType: "video/mp4", size: 201 * MB }, cookie)).status).toBe(422);
    expect(s.audit.rows).toHaveLength(0);
  });

  test("signed out: 401; a participant: 403; no storage or storage failing: 503", async () => {
    const s = setup();
    const ok = { name: "a.mp4", contentType: "video/mp4", size: MB };
    expect((await s.video(ok)).status).toBe(401);
    expect((await s.video(ok, await s.login(alice))).status).toBe(403);
    const off = setup({ storage: false });
    expect((await off.video(ok, await off.login(admin))).status).toBe(503);
    s.mem.state.fail = true;
    expect((await s.video(ok, await s.login(admin))).status).toBe(503);
  });
});

describe("uploads have their own limits", () => {
  const MB = 1024 * 1024;
  test("video signing: 10 in 15 minutes, then 429", async () => {
    const s = setup();
    const cookie = await s.login(admin);
    for (let i = 0; i < 10; i++) expect((await s.video({ name: "a.mp4", contentType: "video/mp4", size: MB }, cookie)).status).toBe(201);
    expect((await s.video({ name: "a.mp4", contentType: "video/mp4", size: MB }, cookie)).status).toBe(429);
  });

  test("opening the library: 30 in 15 minutes, then 429", async () => {
    const s = setup();
    const cookie = await s.login(admin);
    for (let i = 0; i < 30; i++) expect((await s.library(cookie)).status).toBe(200);
    expect((await s.library(cookie)).status).toBe(429);
  });

  test("photo uploads: 60 in 15 minutes, then 429; videos and the library count on their own", async () => {
    const s = setup();
    const cookie = await s.login(admin);
    for (let i = 0; i < 60; i++) expect((await s.upload(new File([JPEG], `p${i}.jpg`), cookie)).status).toBe(201);
    expect((await s.upload(new File([JPEG], "late.jpg"), cookie)).status).toBe(429);
    expect((await s.video({ name: "a.mp4", contentType: "video/mp4", size: MB }, cookie)).status).toBe(201);
    expect((await s.library(cookie)).status).toBe(200);
  });
});

describe("GET /subtitles (public)", () => {
  const VTT = ["WEBVTT", "", "1", "00:00:00.000 --> 00:00:02.000", "Hello", ""].join("\n");
  const video = encodeURIComponent("https://photos.example.com/videos/walk-ab12.mp4");

  test("serves the subtitles of one of our videos as text/vtt, with no sign-in and a short cache", async () => {
    const s = setup({ fetcher: (async () => new Response(VTT)) as unknown as typeof fetch });
    const res = await s.app.handle(new Request(`http://localhost/api/v1/subtitles?video=${video}&v=2026-10-28`));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/vtt");
    expect(res.headers.get("cache-control")).toContain("max-age=300");
    expect(await res.text()).toBe(VTT);
  });

  test("404 when there are none, and for an address that is not one of our videos (nothing is fetched for it)", async () => {
    const asked: string[] = [];
    const s = setup({ fetcher: (async (u: string) => (asked.push(u), new Response("", { status: 404 }))) as unknown as typeof fetch });
    expect((await s.app.handle(new Request(`http://localhost/api/v1/subtitles?video=${video}`))).status).toBe(404);
    expect((await s.app.handle(new Request(`http://localhost/api/v1/subtitles?video=${encodeURIComponent("https://evil.example/videos/a.mp4")}`))).status).toBe(404);
    expect(asked).toEqual(["https://photos.example.com/videos/walk-ab12.vtt"]);
    expect((await s.app.handle(new Request("http://localhost/api/v1/subtitles"))).status).toBe(422);
  });
});

describe("PUT /uploads/direct (files on the server's disk)", () => {
  test("the browser's signed PUT is stored; a tampered one is refused", async () => {
    const root = await mkdtemp(join(tmpdir(), "ktrg-direct-"));
    const storage = createDiskStorage({ root, uploadPath: "/api/v1/uploads/direct", secret: "s".repeat(64) });
    const app = new Elysia({ prefix: "/api/v1" }).use(directUploadRoutes(storage));
    const body = new Uint8Array(3000).fill(7);
    const url = await storage.presignPut("videos/歩く-abc234.mp4", "video/mp4", body.length);
    const put = (address: string, type = "video/mp4") =>
      app.handle(new Request(`http://localhost${address}`, { method: "PUT", headers: { "content-type": type }, body }));
    expect((await put(url.replace("sig=", "sig=x"))).status).toBe(403);
    expect((await put(url, "image/png")).status).toBe(403);
    const res = await put(url);
    expect(res.status).toBe(200);
    expect(await readFile(join(root, "videos/歩く-abc234.mp4"))).toEqual(Buffer.from(body));
  });
});
