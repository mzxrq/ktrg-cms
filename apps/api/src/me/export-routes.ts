import { Elysia } from "elysia";
import { fail } from "../auth/http";
import { routeKit, type KitServices, type RouteOptions } from "../auth/route-kit";
import { SITE } from "../lib/site";
import type { MeService } from "./me-service";

export interface ExportServices extends KitServices {
  me: MeService;
}

/** Each feature's share of the export, by key in the file; reads only the given user's rows. */
export type ExportParts<S> = Record<string, (services: S, userId: string) => Promise<unknown>>;

/** The pooler hung with more than about 5 queries at once (#194): read the parts this many at a time. */
const PARTS_AT_ONCE = 3;

/**
 * GET /me/export: everything the account holds about its owner, as one JSON file to keep (CLAUDE.md Privacy: users can
 * export their data). The profile (with bookmarks) and each part the app lists (export-parts.ts). Only the caller's
 * own data: there is no id to swap.
 */
export function exportRoutes<S extends ExportServices>(getServices: () => S, opts: RouteOptions, parts: ExportParts<S>) {
  const { plugins } = routeKit(getServices, opts);
  return new Elysia({ prefix: "/me", detail: { tags: ["Me"] } }).use(plugins).get(
    "/export",
    async ({ user, set }) => {
      const s = getServices();
      const profile = await s.me.get(user);
      if (!profile) return fail(set, 401, "unauthenticated");
      const entries = Object.entries(parts);
      const data: Record<string, unknown> = {};
      for (let i = 0; i < entries.length; i += PARTS_AT_ONCE) {
        await Promise.all(entries.slice(i, i + PARTS_AT_ONCE).map(async ([key, read]) => (data[key] = await read(s, user.id))));
      }
      set.headers["content-disposition"] = `attachment; filename="${SITE.filePrefix}-my-data.json"`;
      set.headers["cache-control"] = "no-store";
      return { ok: true as const, exportedAt: new Date().toISOString(), profile, ...data };
    },
    { auth: "me.manage", rateLimit: { meExportUser: "user.id" }, detail: { summary: "Download your own data (profile, bookmarks and each feature's records)" } },
  );
}
