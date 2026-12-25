import { expect, test } from "bun:test";
import { Elysia } from "elysia";
import { createMemoryAuditWriter } from "../audit/audit-log";
import { createRateLimiter } from "../auth/rate-limit";
import { createMemoryRateLimitStore } from "../auth/rate-limit-memory-store";
import { createMemorySessionStore } from "../auth/session-memory-store";
import { createSessionService } from "../auth/session-service";
import { apiBase } from "../lib/api-errors";
import type { MailMessage } from "../lib/mailer";
import { contactRoutes, createContactService } from "./contact";

function setup(opts: { to?: string; broken?: boolean } = { to: "staff@example.com" }) {
  const sent: MailMessage[] = [];
  const logged: string[] = [];
  const mailer = { send: async (m: MailMessage) => { if (opts.broken) throw new Error("550 visitor@example.com refused"); sent.push(m); } };
  const services = {
    session: createSessionService({ store: createMemorySessionStore(new Map()).store }),
    rateLimit: createRateLimiter({ store: createMemoryRateLimitStore().store, secret: "s".repeat(32) }),
    audit: createMemoryAuditWriter().writer,
    contact: createContactService({ mailer, to: opts.to, log: (l) => logged.push(l) }),
  };
  const app = new Elysia().use(apiBase()).use(contactRoutes(() => services, { secureCookies: false, trustProxy: true }));
  const post = async (body: unknown, ip = "192.0.2.1") => {
    const res = await app.handle(new Request("http://localhost/contact", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(body) }));
    return { status: res.status, body: (await res.json()) as { error?: string } };
  };
  return { post, sent, logged };
}
const message = { email: "visitor@example.com", message: "コース3について\n教えてください。" };

test("goes to staff only, with the visitor as the reply address", async () => {
  const { post, sent } = setup();
  expect((await post({ ...message, name: "山田\n花子", publicId: "00048271" })).status).toBe(200);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ to: "staff@example.com", replyTo: "visitor@example.com" });
  expect(sent[0]!.text).toContain("お名前: 山田 花子\n");
  expect(sent[0]!.text).toContain("00048271");
  expect(sent[0]!.text).toContain("コース3について\n教えてください。");
});

test("refuses an empty message, a bad address and an over-long text", async () => {
  const { post, sent } = setup();
  for (const bad of [{ message: "  \n " }, { email: "nobody" }, { email: "a@b.jp\r\nBcc: c@d.jp" }, { message: "あ".repeat(2001) }]) {
    expect((await post({ ...message, ...bad })).status).toBe(422);
  }
  expect(sent).toHaveLength(0);
});

test("says so when it could not be sent, and never logs the address", async () => {
  expect(await setup({}).post(message)).toEqual({ status: 503, body: { ok: false, error: "contact_unavailable" } as never });
  const broken = setup({ to: "staff@example.com", broken: true });
  expect((await broken.post(message)).status).toBe(503);
  expect(broken.logged.join()).toContain("[contact]");
  expect(broken.logged.join()).not.toContain("@");
});

test("five per connection, and a cap for everyone together", async () => {
  const one = setup();
  for (let i = 0; i < 5; i++) expect((await one.post(message)).status).toBe(200);
  expect((await one.post(message)).status).toBe(429);
  const many = setup();
  for (let i = 0; i < 100; i++) await many.post(message, `198.51.100.${i}`);
  expect((await many.post(message, "203.0.113.9")).status).toBe(429);
  expect(many.sent).toHaveLength(100);
});
