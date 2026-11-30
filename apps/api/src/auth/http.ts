import type { AuditWriter } from "../audit/audit-log";
import { deviceLabel } from "./device-label";
import type { ErrorCode } from "../lib/api-errors";
import { clientIp } from "../lib/client-ip";
import type { RateLimitResult } from "./rate-limit";
import type { AuthUser } from "./user";
import {
  clearSessionCookie,
  readCookie,
  serializeSessionCookie,
  sessionCookieName,
} from "./session";
import type { Authenticated, SessionService } from "./session-service";

type Headers = Record<string, string | undefined>;
export type SetLike = { status?: number | string; headers: Record<string, string | number> };
type Ctx = { headers: Headers; request: Request; server: unknown };

/**
 * Small helpers shared by the auth route files: client IP, the 429 answer, and
 * reading the session cookie. `secureCookies` is true in production (HTTPS);
 * `trustProxy` says whether X-Forwarded-For can be believed.
 */
export function createHttpHelpers(opts: {
  secureCookies: boolean;
  trustProxy: boolean;
  getSession: () => SessionService;
  /** When given, editor and admin logins and logouts are written to the audit log. */
  getAudit?: () => AuditWriter;
}) {
  const cookieName = sessionCookieName(opts.secureCookies);

  const cookieFor = (token: string, expiresAt: Date) =>
    serializeSessionCookie({
      name: cookieName,
      value: token,
      maxAgeSec: (expiresAt.getTime() - Date.now()) / 1000,
      secure: opts.secureCookies,
    });

  /** The session behind the request's cookie, re-issuing the cookie if the expiry slid. */
  async function session(headers: Headers, set: SetLike): Promise<Authenticated | null> {
    const token = readCookie(headers.cookie, cookieName);
    const auth = token ? await opts.getSession().authenticate(token) : null;
    if (!auth || !token) return null;
    if (auth.refreshed) set.headers["set-cookie"] = cookieFor(token, auth.expiresAt);
    return auth;
  }

  /** Editors and admins only: their sign-ins are worth a record; every participant visit is not. */
  async function auditStaff(user: AuthUser, action: "session.login" | "session.logout") {
    if (user.role === "participant" || !opts.getAudit) return;
    try {
      await opts.getAudit().record({ actorUserId: user.id, action, targetId: user.id });
    } catch {
      // A failed record must not lock the person out; the message names no one.
      console.error(`[api] could not write the ${action} audit entry`);
    }
  }

  return {
    auditStaff,
    cookieName,
    cookieFor,
    clearCookie: () => clearSessionCookie(cookieName, opts.secureCookies),
    tokenFrom: (headers: Headers) => readCookie(headers.cookie, cookieName),

    ipOf: ({ headers, request, server }: Ctx) =>
      clientIp({
        headers,
        requestIp: (server as { requestIP?: (r: Request) => { address: string } | null } | null)?.requestIP?.(
          request,
        )?.address,
        trustProxy: opts.trustProxy,
      }),

    /** Sets a 429 with Retry-After and returns the body, or returns null when allowed. */
    tooMany(set: SetLike, r: RateLimitResult) {
      if (r.allowed) return null;
      set.status = 429;
      set.headers["retry-after"] = String(r.retryAfterSec);
      return { ok: false as const, error: "rate_limited" as const };
    },

    session,

    /** The session has a new token: hand it to the browser. */
    setToken(set: SetLike, token: string, expiresAt: Date): void {
      set.headers["set-cookie"] = cookieFor(token, expiresAt);
    },

    /** Start a session for a user who just logged in (email code or passkey) and set its cookie. */
    /** `userAgent`: the browser's, only to name the device in the device list (deviceLabel); it is not kept. */
    async startSession(set: SetLike, user: AuthUser, options?: { fresh?: boolean; userAgent?: string }): Promise<void> {
      const { token, expiresAt } = await opts.getSession().create(user, { fresh: options?.fresh, deviceLabel: deviceLabel(options?.userAgent) });
      set.headers["set-cookie"] = cookieFor(token, expiresAt);
      await auditStaff(user, "session.login");
    },

    /** The user behind the request's session cookie, re-issuing the cookie if the expiry slid. */
    async authenticate(headers: Headers, set: SetLike): Promise<AuthUser | null> {
      return (await session(headers, set))?.user ?? null;
    },
  };
}

export type HttpHelpers = ReturnType<typeof createHttpHelpers>;

/**
 * Answer with an error: sets the status and returns the `{ ok: false, error }` body every
 * endpoint uses. `return fail(set, 409, "no_email")`. The code must be in ERROR_CODES
 * (lib/api-errors.ts).
 */
export function fail<const Status extends number, const Code extends ErrorCode>(set: SetLike, status: Status, error: Code) {
  set.status = status;
  return { ok: false as const, error };
}
