import { Elysia } from "elysia";
import type { AuditWriter } from "../audit/audit-log";
import { auditTrail } from "../audit/audit-trail";
import { authGuards } from "./guards";
import { createHttpHelpers, type HttpHelpers } from "./http";
import { normalizeEmail } from "./otp";
import { AUTH_LIMITS, type RateLimiter } from "./rate-limit";
import type { SessionService } from "./session-service";

/** How every route file is set up: true in production (HTTPS cookies); whether X-Forwarded-For is believed. */
export interface RouteOptions {
  secureCookies: boolean;
  trustProxy?: boolean;
}

/** The services the shared route options (auth, audit, rateLimit) need. */
export interface KitServices {
  session: SessionService;
  rateLimit: RateLimiter;
  audit: AuditWriter;
}

/**
 * Where a rate-limit identifier comes from:
 * - "ip"          the client IP (X-Forwarded-For only behind a trusted proxy)
 * - "user.id"     the logged-in user (needs `auth` on the route)
 * - "user.email"  the logged-in user's email (needs `auth`)
 * - "body.email"  the `email` field of the request body, normalized
 * - "body.email+ip" that email as asked from this IP: so one person burning the limit cannot lock the address's owner out
 * - "body.email+network" that email as asked from this IP's network (IPv4 /24, IPv6 /48): one place hopping between
 *   addresses still counts as one, and nobody elsewhere can use up the owner's count (decided 2026-11-30)
 */
export type LimitKey = "ip" | "user.id" | "user.email" | "body.email" | "body.email+ip" | "body.email+network";

/** The network an IP belongs to: its first three IPv4 parts (/24) or IPv6 groups (/48). Anything else stays as it is. */
export function networkOf(ip: string): string {
  const v4 = /^(?:::ffff:)?(\d+\.\d+\.\d+)\.\d+$/i.exec(ip);
  if (v4) return `${v4[1]}.0/24`;
  if (!ip.includes(":")) return ip;
  const [head = "", tail = ""] = ip.toLowerCase().split("::");
  const front = head ? head.split(":") : [];
  const back = ip.includes("::") ? (tail ? tail.split(":") : []) : [];
  const groups = ip.includes("::") ? [...front, ...Array(Math.max(0, 8 - front.length - back.length)).fill("0"), ...back] : front;
  return `${groups.slice(0, 3).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/48`;
}

/** `{ rateLimit: { otpVerifyEmail: "body.email", otpVerifyIp: "ip" } }`: which AUTH_LIMITS rule counts what. */
export type RateLimitSpec = Partial<Record<keyof typeof AUTH_LIMITS, LimitKey>>;

type LimitContext = {
  user?: { id: string; email: string | null };
  body?: unknown;
  headers: Record<string, string | undefined>;
  request: Request;
  server: unknown;
  set: Parameters<HttpHelpers["tooMany"]>[0];
};

function identifier(key: LimitKey, ctx: LimitContext, http: HttpHelpers): string | null {
  switch (key) {
    case "ip":
      return http.ipOf(ctx);
    case "user.id":
      return ctx.user?.id ?? null;
    case "user.email":
      return ctx.user?.email ?? null;
    case "body.email": {
      const email = (ctx.body as { email?: unknown } | undefined)?.email;
      return typeof email === "string" ? normalizeEmail(email) : null;
    }
    case "body.email+ip": {
      const email = identifier("body.email", ctx, http);
      return email === null ? null : `${email}|${http.ipOf(ctx)}`;
    }
    case "body.email+network": {
      const email = identifier("body.email", ctx, http);
      return email === null ? null : `${email}|${networkOf(http.ipOf(ctx))}`;
    }
  }
}

/**
 * The shared setup of a route file: the HTTP helpers and one plugin that adds three route
 * options, so a route says what it needs instead of repeating the code:
 *
 *   .post("/x", handler, {
 *     auth: "me.manage",                                      // login + permission (guards.ts)
 *     rateLimit: { meDeletionUser: "user.id" },               // 429 + Retry-After when over
 *     audit: "user.deletion_request",                         // record it on success (audit-trail.ts)
 *   })
 *
 * Rate limits run after validation and after `auth`, before the handler. Every listed rule
 * counts the hit (so none is skipped) and the longest wait is reported. When an identifier
 * is missing (a passkey-only account has no email) only that rule is skipped; the others still count.
 */
export function routeKit<S extends KitServices>(getServices: () => S, opts: RouteOptions) {
  const http = createHttpHelpers({
    secureCookies: opts.secureCookies,
    trustProxy: opts.trustProxy ?? false,
    getSession: () => getServices().session,
    getAudit: () => getServices().audit,
  });

  // Not named: a named plugin is shared between route files, closures and all.
  const rateLimits = new Elysia().macro({
    rateLimit: (spec: RateLimitSpec) => ({
      // Name every field this reads in the parameters: Elysia only prepares (parses) the parts
      // of the request a hook visibly uses, so reading `headers` through a cast would see none.
      beforeHandle: async ({ headers, request, server, body, set, status, ...rest }) => {
        const user = (rest as { user?: LimitContext["user"] }).user;
        const c: LimitContext = { headers, request, server, body, set, user };
        const hits: { rule: (typeof AUTH_LIMITS)[keyof typeof AUTH_LIMITS]; identifier: string }[] = [];
        for (const [rule, key] of Object.entries(spec) as [keyof typeof AUTH_LIMITS, LimitKey][]) {
          const id = identifier(key, c, http);
          if (id !== null) hits.push({ rule: AUTH_LIMITS[rule], identifier: id }); // a missing one skips only its own rule
        }
        if (hits.length === 0) return;
        const limited = http.tooMany(c.set, await getServices().rateLimit.checkAll(hits));
        // status(), not the bare body: a bare body would join the route's success type.
        if (limited) return status(429, limited);
      },
    }),
  });

  const plugins = new Elysia()
    .use(authGuards({ getSession: () => getServices().session, secureCookies: opts.secureCookies }))
    .use(auditTrail({ getAudit: () => getServices().audit }))
    .use(rateLimits);

  return { http, plugins };
}
