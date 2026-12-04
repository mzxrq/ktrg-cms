// Small notice helpers with no server imports, so the admin's page preview (a client component) can use them.
// lib/notices.ts reads the API and must stay on the server (client-boundary.test.ts).

import type { TrailNotice } from "./notices";

/** How many notices the home page shows; the rest are on /notices (2026-12-04, user: at most 5). */
export const HOME_NOTICES = 5;

/** Where a notice's "read more" goes: a page at /p/<slug>, a post at /blog/<id>; null when it links nowhere. */
export function noticeHref(n: Pick<TrailNotice, "post">): string | null {
  const p = n.post;
  if (!p) return null;
  if (p.kind === "page") return p.slug ? `/p/${p.slug}` : null;
  return `/blog/${p.id}`;
}
