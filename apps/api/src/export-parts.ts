import type { ExportParts } from "./me/export-routes";
import type { CommentService } from "./posts/comments";
import type { StampService } from "./stamps/stamp-service";

/**
 * What GET /me/export adds next to the profile: one entry per feature that keeps data about the person. This app's
 * list; another app built on the same core lists its own. Only the person's own rows, never the staff's side (flag
 * reasons, audit rows, restriction notes).
 */
export const EXPORT_PARTS: ExportParts<{ stamps: Pick<StampService, "listMine" | "listCompletions">; comments: Pick<CommentService, "mine"> }> = {
  stamps: async (s, userId) => (await s.stamps.listMine(userId)).map((x) => ({ spotId: x.spotId, routeId: x.routeId, createdAt: x.createdAt.toISOString() })),
  completions: async (s, userId) => (await s.stamps.listCompletions(userId)).map((c) => ({ rallyId: c.rallyId, completedAt: c.completedAt.toISOString() })),
  comments: async (s, userId) =>
    (await s.comments.mine(userId)).map((c) => ({ postId: c.postId, postTitle: c.postTitle, body: c.body, status: c.status, createdAt: c.createdAt.toISOString() })),
};
