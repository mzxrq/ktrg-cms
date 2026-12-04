import type { AuditWriter } from "../audit/audit-log";
import { createMemoryListStore } from "../admin-lists/list-memory-store";
import type { NoticeFields, NoticeLink, NoticeStore } from "./notice-types";

export const NOTICE_AUDIT = { create: "notice.create", update: "notice.update", delete: "notice.delete" } as const;

/** A post a notice may link to, as the memory store knows it. */
export type MemoryNoticePost = NoticeLink & { published: boolean; publishedOn: string };

/** In-memory notices for tests and the dev page; `routes` are the route ids that exist, `posts` the posts that exist. */
export function createMemoryNoticeStore(audit: AuditWriter, opts: { now?: () => Date; routes?: Iterable<string>; posts?: Iterable<MemoryNoticePost> } = {}) {
  const list = createMemoryListStore<NoticeFields>(audit, NOTICE_AUDIT, opts);
  const routes = new Set(opts.routes);
  const posts = new Map([...(opts.posts ?? [])].map((p) => [p.id, p]));
  const store: NoticeStore = {
    ...list.store,
    async routeExists(id) {
      return routes.has(id);
    },
    async postExists(id) {
      return posts.has(id);
    },
    async listPublic(today) {
      return [...list.rows.values()]
        .filter((n) => n.published && (n.expiresOn === null || n.expiresOn >= today))
        .sort((a, b) => Number(b.closure) - Number(a.closure) || b.verifiedOn.localeCompare(a.verifiedOn))
        .map((n) => {
          const p = n.postId ? posts.get(n.postId) : undefined;
          return { ...n, post: p && p.published && p.publishedOn <= today ? { id: p.id, kind: p.kind, slug: p.slug } : null };
        });
    },
  };
  return { store, rows: list.rows, routes, posts };
}
