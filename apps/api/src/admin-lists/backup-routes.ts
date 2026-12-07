import { Elysia } from "elysia";
import { routeKit, type KitServices, type RouteOptions } from "../auth/route-kit";
import type { ContentService } from "../content/content-service";
import type { ListReader } from "./list-service";
import type { ListRow, ListUi } from "./list-types";
import { rowOut } from "./list-routes";

/** The most pages read from one list (a list page is PAGE_SIZE rows); a runaway list cannot make the download endless. */
const MAX_PAGES = 50;

type Readable<S> = { key: string; ui: ListUi; service: (s: S) => ListReader<ListRow> };

/**
 * GET /admin/backup (2026-12-07, user: a CMS can download its content): every course with its waypoints, and every row of
 * the content lists (those with history: posts, notices, banners, places, writers, tags), as one JSON file. Never accounts,
 * stamps, comments or the change log, so no personal data leaves. Admin only, rate limited, recorded in the change log.
 */
export function backupRoutes<S extends KitServices & { content: ContentService }>(lists: readonly Readable<S>[], getServices: () => S, opts: RouteOptions) {
  const { plugins } = routeKit(getServices, opts);
  return new Elysia({ prefix: "/admin/backup", detail: { tags: ["Admin lists"] } }).use(plugins).get(
    "/",
    async ({ user, set }) => {
      const s = getServices();
      // One after another, not all at once: many parallel queries in one request once hung the database pool.
      const courses = [];
      for (const summary of await s.content.listRoutes()) courses.push(await s.content.getRoute(summary.id));
      const content: Record<string, unknown[]> = {};
      for (const def of lists.filter((l) => l.ui.history)) {
        const rows: unknown[] = [];
        let cursor: string | undefined;
        for (let page = 0; page < MAX_PAGES; page++) {
          const got = await def.service(s).list(cursor, { filter: {}, fields: def.ui.fields });
          rows.push(...got.items.map(rowOut));
          if (!got.next) break;
          cursor = got.next;
        }
        content[def.key] = rows;
      }
      await s.audit.record({ actorUserId: user.id, action: "site.backup", targetId: null });
      const day = new Date().toISOString().slice(0, 10);
      set.headers["content-disposition"] = `attachment; filename="site-content-${day}.json"`;
      set.headers["cache-control"] = "no-store";
      return { ok: true as const, madeAt: new Date().toISOString(), courses, content };
    },
    { auth: "site.manage", rateLimit: { adminWriteUser: "user.id" } },
  );
}
