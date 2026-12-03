import { Elysia } from "elysia";
import type { ApiError } from "../lib/api-errors";
import { createHttpHelpers, type HttpHelpers, type SetLike } from "./http";
import { SESSION_SECURITY } from "../openapi";
import { BLOCKED_WHEN_RESTRICTED, can, needsFreshLogin, needsStaffCheck, type Permission } from "./permissions";
import type { SessionService } from "./session-service";

export const UNAUTHENTICATED = { ok: false, error: "unauthenticated" } as const satisfies ApiError;
export const FORBIDDEN = { ok: false, error: "forbidden" } as const satisfies ApiError;
/** An admin restricted this account: it can look but not take part. */
export const ACCOUNT_RESTRICTED = { ok: false, error: "account_restricted" } as const satisfies ApiError;
/** The role is allowed, but this permission needs a fresh login: run POST /auth/reauth/request + verify. */
export const REAUTH_REQUIRED = { ok: false, error: "reauth_required" } as const satisfies ApiError;
/** The role is allowed, but the admin check is out of date: run POST /auth/reauth/request + verify. */
export const STAFF_CHECK_REQUIRED = { ok: false, error: "staff_check_required" } as const satisfies ApiError;

/**
 * Route guards. Use the plugin, then name the permission a route needs:
 *
 *   new Elysia()
 *     .use(authGuards({ getSession, secureCookies }))
 *     .get("/public", () => "anyone")                                        // no guard
 *     .get("/me", ({ user }) => user.id, { auth: "me.manage" })              // any logged-in account
 *     .post("/routes", ({ user }) => ..., { auth: "route.manage" })          // admins only
 *
 * - Not logged in, or the session ended: 401 `unauthenticated`.
 * - Logged in but the role lacks the permission: 403 `forbidden`.
 * - Allowed, but the permission needs a fresh login (FRESH_LOGIN_REQUIRED) and the last
 *   login or re-check is older than FRESH_LOGIN_MS: 403 `reauth_required`. Only someone
 *   who has the permission is ever told this.
 * - Allowed, but the permission is staff-only and the admin check is out of date (STAFF_CHECK_MS): 403 `staff_check_required`.
 * - Otherwise the handler runs, with `user` set (never null) from the database on every
 *   request, so a role change or a deleted session takes effect immediately. `authSession`
 *   carries the session id and its `freshUntil`.
 *
 * The 401 and 403 bodies are fixed and say nothing about why, so they reveal nothing about
 * other accounts or about what exists.
 */
export function authGuards(opts: { getSession: () => SessionService; secureCookies: boolean }) {
  const http = createHttpHelpers({
    secureCookies: opts.secureCookies,
    trustProxy: false, // guards do not use the client IP
    getSession: opts.getSession,
  });

  return new Elysia({ name: "auth-guards" }).macro({
    auth: (permission: Permission) => ({
      // API docs: this route needs the session cookie, and this permission.
      detail: {
        security: SESSION_SECURITY,
        description: `Needs a login with the \`${permission}\` permission${needsFreshLogin(permission) ? " and a fresh login (POST /auth/reauth/verify in the last 10 minutes)" : ""}.`,
      },
      resolve: async ({ headers, set, status }) => {
        const auth = await http.session(headers, set);
        if (!auth) return status(401, UNAUTHENTICATED);
        const { user } = auth;
        if (!can(user.role, permission)) return status(403, FORBIDDEN);
        if (user.restricted && BLOCKED_WHEN_RESTRICTED.includes(permission)) return status(403, ACCOUNT_RESTRICTED);
        if (needsStaffCheck(permission) && !auth.staffChecked) return status(403, STAFF_CHECK_REQUIRED);
        if (needsFreshLogin(permission) && !auth.fresh) {
          return status(403, REAUTH_REQUIRED);
        }
        return { user, authSession: { id: auth.sessionId, expiresAt: auth.expiresAt, rotateDue: auth.rotateDue, freshUntil: auth.freshUntil, staffChecked: auth.staffChecked } };
      },
    }),
    /**
     * For public reads: never refuses, only says whether the caller may also see admin-only courses (`course.preview`,
     * staff check included). No cookie, no database read. A route using it must not let a shared cache keep a preview answer.
     */
    preview: (on: boolean) => ({
      resolve: async ({ headers, set }) => ({ preview: on && (await mayPreview(http, headers, set)) }),
    }),
  });
}

/** May the caller also see admin-only courses? Signed in, `course.preview`, admin check current. No cookie: no read. */
async function mayPreview(http: Pick<HttpHelpers, "session">, headers: Record<string, string | undefined>, set: SetLike): Promise<boolean> {
  const auth = await http.session(headers, set);
  return !!auth && can(auth.user.role, "course.preview") && auth.staffChecked;
}

/** The same check for route files that do not use the guards plugin (the public rallies). */
export function previewChecker(opts: { getSession: () => SessionService; secureCookies: boolean }) {
  const http = createHttpHelpers({ secureCookies: opts.secureCookies, trustProxy: false, getSession: opts.getSession });
  return (headers: Record<string, string | undefined>, set: SetLike) => mayPreview(http, headers, set);
}
export type PreviewCheck = ReturnType<typeof previewChecker>;
