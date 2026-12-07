import { Elysia, t } from "elysia";
import { fail } from "../auth/http";
import { publicCache } from "../lib/public-cache";
import type { PreviewCheck } from "../auth/guards";
import type { ContentService } from "../content/content-service";
import type { RallyAdminService } from "./rally-admin-service";

/**
 * What visitors read about rallies. No login, published rallies only, in their order. A rally of places lists its
 * published stamp places; a rally of courses lists its courses, each with its published stamp places and their status (so
 * the page can tell, from the visitor's own stamps, how far along they are). Drafts are never named.
 *
 * Building the answer takes a handful of queries however many rallies there are, and it is kept for `ttlMs` (like the
 * public route list): a change in the admin shows after at most that long. One rally's own page is kept the same way.
 */
export function rallyPublicRoutes(getServices: () => { rallyAdmin: RallyAdminService; content: ContentService }, ttlMs = 0, mayPreview: PreviewCheck = async () => false) {
  /**
   * A hidden course is not there: its own rally goes, and its places leave every other rally (a place whose home course it
   * is). Hidden means 下書き (for everyone) or admin-only (unless `preview`, an admin; that answer is never kept).
   */
  const build = async (preview = false) => {
    const all = await getServices().rallyAdmin.publicRallies();
    // 下書き courses are hidden from everyone; admin-only ones unless an admin asks (preview).
    const hidden = await getServices().content.hiddenRouteIds(preview);
    const rallies = all.flatMap((r) => {
      const courses = r.courses.filter((c) => !hidden.has(c.routeId));
      if (r.courses.length > 0 && courses.length === 0) return [];
      return [{ ...r, courses, places: r.places.filter((p) => !hidden.has(p.routeId)) }];
    });
    return { ok: true as const, rallies };
  };

  /**
   * One published rally with what its own page needs: every stamp place with its checked position, radius and status (so a
   * visitor near one can stamp it from the rally page), the route to open on the map, a photo, and when it was last changed.
   * A place without a checked position is left out, like everywhere else. Null for a draft or a rally that is not there.
   */
  const buildOne = async (id: string, preview = false) => {
    const { rallyAdmin, content } = getServices();
    const found = await rallyAdmin.getRally(id);
    if (!found || !found.rally.published) return null;
    // A hidden course is left out (a 下書き one always, an admin-only one without preview; publicRoute gives none of their
    // places either); a rally made only of such courses is not there.
    if ("courses" in found) {
      const hidden = await content.hiddenRouteIds(preview);
      const shown = found.courses.filter((c) => !hidden.has(c.routeId));
      if (found.courses.length > 0 && shown.length === 0) return null;
      found.courses = shown;
    }
    const routeIds = "places" in found ? [...new Set(found.places.filter((p) => p.published).map((p) => p.routeId))] : found.courses.map((c) => c.routeId);
    const routes = new Map<string, NonNullable<Awaited<ReturnType<typeof content.publicRoute>>>>();
    // Three courses at a time: the mound rally spans about 19, one after another was slow, and more at once hangs the pool.
    for (let i = 0; i < routeIds.length; i += 3) {
      const batch = routeIds.slice(i, i + 3);
      const got = await Promise.all(batch.map((rid) => content.publicRoute(rid, preview)));
      got.forEach((r, k) => r && routes.set(batch[k]!, r));
    }
    const spotOf = (rid: string, spotId: string) => routes.get(rid)?.spots.find((s) => s.id === spotId);
    // `slot`: the place's number in the rally (two places with one slot make one seal); a rally of courses numbers them in order.
    const stampPlace = (rid: string, s: NonNullable<ReturnType<typeof spotOf>>, slot: number) => ({
      id: s.id,
      routeId: rid,
      slot,
      nameJa: s.nameJa,
      nameEn: s.nameEn,
      status: s.status,
      radiusM: s.radiusM,
      photoUrl: s.photoUrl,
      descriptionJa: s.descriptionJa,
      descriptionEn: s.descriptionEn,
      nameKana: s.nameKana ?? null,
      historyJa: s.historyJa ?? null,
      historyEn: s.historyEn ?? null,
      statusNoteJa: s.statusNoteJa,
      statusNoteEn: s.statusNoteEn,
      lat: s.position ? s.position.lat : null,
      lng: s.position ? s.position.lng : null,
      // Where the stamp is pressed when not at the place (遥拝); null: at lat/lng.
      stampPosition: s.stampFrom?.position ?? null,
      // Which spot's status decides its stamp (the phone works it out with stampStatusSource, as the stop page does).
      detached: s.detached,
      stampFrom: s.stampFrom ? { id: s.stampFrom.id, status: s.stampFrom.status, radiusM: s.stampFrom.radiusM } : null,
    });
    const places =
      "places" in found
        ? found.places
            .filter((p) => p.published)
            .sort((a, b) => a.position - b.position)
            .flatMap((p) => {
              const s = spotOf(p.routeId, p.spotId);
              return s ? [stampPlace(p.routeId, s, p.position)] : [];
            })
        : [...found.courses]
            .sort((a, b) => a.position - b.position)
            .flatMap((c) => (routes.get(c.routeId)?.spots ?? []).map((s) => ({ c, s })))
            .map(({ c, s }, i) => stampPlace(c.routeId, s, i + 1));
    const courses = "courses" in found ? [...found.courses].sort((a, b) => a.position - b.position).map((c) => ({ routeId: c.routeId, nameJa: c.nameJa, nameEn: c.nameEn })) : [];
    // How to get to each course, once per course (the book page shows the course of the place it is open on).
    const routeAccess = [...routes].map(([routeId, r]) => ({ routeId, accessJa: r.route.accessJa ?? null, accessEn: r.route.accessEn ?? null }));
    const photoUrl = routeIds.map((rid) => routes.get(rid)?.route.photoUrl ?? null).find((u) => u !== null) ?? null;
    const photoCredit = routeIds.map((rid) => routes.get(rid)?.route).find((r) => r?.photoUrl)?.photoCredit ?? null;
    return {
      id: found.rally.id,
      kind: found.rally.kind,
      nameJa: found.rally.nameJa,
      nameEn: found.rally.nameEn,
      updatedAt: found.rally.updatedAt.toISOString(),
      photoUrl,
      photoCredit,
      places,
      courses,
      routes: routeAccess,
    };
  };

  let kept: { at: number; value: ReturnType<typeof build> } | null = null;
  // Each rally's own answer, kept like the list. Only published rallies are kept (a 404 is dropped), so the map holds at most
  // one entry per published rally.
  const keptOne = new Map<string, { at: number; value: ReturnType<typeof buildOne> }>();
  const one = (id: string) => {
    const hit = keptOne.get(id);
    if (ttlMs > 0 && hit && Date.now() - hit.at < ttlMs) return hit.value;
    const value = buildOne(id);
    if (ttlMs > 0) {
      keptOne.set(id, { at: Date.now(), value });
      value.then((r) => r === null && keptOne.delete(id)).catch(() => keptOne.delete(id)); // never keep a 404 or a failure
    }
    return value;
  };
  return new Elysia({ detail: { tags: ["Content"] } })
    .get(
      "/rallies/:id",
      async ({ params, set, headers }) => {
        const preview = await mayPreview(headers, set);
        const rally = preview ? await buildOne(params.id, true) : await one(params.id);
        if (!rally) return fail(set, 404, "not_found");
        if (preview) set.headers["cache-control"] = "private, no-store";
        else publicCache(set, 60);
        return { ok: true as const, rally };
      },
      { params: t.Object({ id: t.String({ format: "uuid" }) }), detail: { summary: "One published rally, with its places and their positions" } },
    )
    .get(
    "/rallies",
    async ({ set, headers }) => {
      if (await mayPreview(headers, set)) {
        set.headers["cache-control"] = "private, no-store";
        return build(true);
      }
      if (ttlMs > 0 && kept && Date.now() - kept.at < ttlMs) return kept.value;
      const value = build();
      if (ttlMs > 0) {
        kept = { at: Date.now(), value };
        value.catch(() => (kept = null)); // never keep a failure
      }
      return value;
    },
    { detail: { summary: "The published stamp rallies, with what is in each" } },
  );
}
