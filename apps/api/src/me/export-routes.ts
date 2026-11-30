import { Elysia } from "elysia";
import { fail } from "../auth/http";
import { routeKit, type KitServices, type RouteOptions } from "../auth/route-kit";
import type { CommentService } from "../posts/comments";
import type { StampService } from "../stamps/stamp-service";
import type { MeService } from "./me-service";

export interface ExportServices extends KitServices {
  me: MeService;
  stamps: Pick<StampService, "listMine" | "listCompletions">;
  comments: Pick<CommentService, "mine">;
}

/**
 * GET /me/export: everything the account holds about its owner, as one JSON file to keep (CLAUDE.md Privacy: users can
 * export their data). The profile, the stamps (place, course, when), finished rallies, bookmarks (in the profile) and the
 * comments they wrote. Never the staff's side: no flag reasons, audit rows or restriction notes. Only the caller's own
 * data: there is no id to swap.
 */
export function exportRoutes(getServices: () => ExportServices, opts: RouteOptions) {
  const { plugins } = routeKit(getServices, opts);
  return new Elysia({ prefix: "/me", detail: { tags: ["Me"] } }).use(plugins).get(
    "/export",
    async ({ user, set }) => {
      const s = getServices();
      const profile = await s.me.get(user);
      if (!profile) return fail(set, 401, "unauthenticated");
      // Three reads together (at most 3 at once: the pooler hung with more, see #194).
      const [stamps, completions, comments] = await Promise.all([s.stamps.listMine(user.id), s.stamps.listCompletions(user.id), s.comments.mine(user.id)]);
      set.headers["content-disposition"] = 'attachment; filename="katsuragi-my-data.json"';
      set.headers["cache-control"] = "no-store";
      return {
        ok: true as const,
        exportedAt: new Date().toISOString(),
        profile,
        stamps: stamps.map((x) => ({ spotId: x.spotId, routeId: x.routeId, createdAt: x.createdAt.toISOString() })),
        completions: completions.map((c) => ({ rallyId: c.rallyId, completedAt: c.completedAt.toISOString() })),
        comments: comments.map((c) => ({ postId: c.postId, postTitle: c.postTitle, body: c.body, status: c.status, createdAt: c.createdAt.toISOString() })),
      };
    },
    { auth: "me.manage", rateLimit: { meExportUser: "user.id" }, detail: { summary: "Download your own data (profile, stamps, finished rallies, bookmarks, comments)" } },
  );
}
