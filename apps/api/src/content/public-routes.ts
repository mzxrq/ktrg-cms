import { publicCache } from "../lib/public-cache";
import { createHash } from "node:crypto";
import { Elysia, t } from "elysia";
import { fail } from "../auth/http";
import { routeKit, type KitServices, type RouteOptions } from "../auth/route-kit";
import type { ContentService, PublicSpot } from "./content-service";

const spotOut = (s: PublicSpot) => ({ ...s, statusUpdatedAt: s.statusUpdatedAt ? s.statusUpdatedAt.toISOString() : null });
const idParams = t.Object({ id: t.String({ format: "uuid" }) });

/** An answer that may hold an admin-only course: for this admin only, never kept by the edge or a shared cache. */
const privateAnswer = (set: { headers: Record<string, string | number | undefined> }) => (set.headers["cache-control"] = "private, no-store");

/**
 * What visitors read. No login. All routes are listed (the ones without a published place are "soon");
 * a place appears only when published, and its position only when a person has checked it.
 * A draft place answers 404, exactly like one that does not exist. An admin-only course (and every place whose home
 * course it is) answers like a missing one too, except to an admin (`preview`), whose answer is private.
 */
export function publicContentRoutes(getServices: () => KitServices & { content: ContentService }, opts: RouteOptions) {
  const { plugins } = routeKit(getServices, opts);
  const getContent = () => getServices().content;
  return new Elysia({ detail: { tags: ["Content"] } })
    .use(plugins)
    .get(
      "/routes",
      async ({ set, preview }) => {
        if (preview) privateAnswer(set);
        else publicCache(set);
        return { ok: true as const, routes: await getContent().publicRoutes(preview) };
      },
      { preview: true },
    )
    .get(
      "/routes/:id",
      async ({ params, set, preview }) => {
        const found = await getContent().publicRoute(params.id, preview);
        if (preview) privateAnswer(set);
        else if (found) publicCache(set);
        return found ? { ok: true as const, route: found.route, spots: found.spots.map(spotOut), points: found.points.map(spotOut) } : fail(set, 404, "not_found");
      },
      { params: idParams, preview: true },
    )
    .get(
      "/spots/status",
      async ({ headers, preview }) => {
        const spots = (await getContent().publicSpotStatuses(preview))
          .sort((a, b) => (a.id < b.id ? -1 : 1)) // same data, same ETag
          .map((s) => ({ ...s, statusUpdatedAt: s.statusUpdatedAt ? s.statusUpdatedAt.toISOString() : null }));
        const body = JSON.stringify({ ok: true, spots });
        const etag = `"${createHash("sha1").update(body).digest("base64url")}"`;
        // no-cache: the browser keeps the copy but asks again every time, and gets a 304 when nothing changed.
        const h = { etag, "cache-control": preview ? "private, no-cache" : "no-cache", "content-type": "application/json" };
        return headers["if-none-match"] === etag ? new Response(null, { status: 304, headers: h }) : new Response(body, { headers: h });
      },
      { preview: true },
    )
    .get(
      "/spots/:id",
      async ({ params, set, preview }) => {
        const spot = await getContent().publicSpot(params.id, preview);
        if (preview) privateAnswer(set);
        return spot ? { ok: true as const, spot: spotOut(spot) } : fail(set, 404, "not_found");
      },
      { params: idParams, preview: true },
    );
}
