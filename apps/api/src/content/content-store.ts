import { and, asc, between, count, desc, eq, getTableColumns, gt, inArray, isNotNull, isNull, max, ne, or, sql } from "drizzle-orm";
import { writeAudit } from "../audit/audit-store";
import type { Db } from "../db/client";
import { auditLog, rallies, rallyCompletions, rallyRoutes, rallySpots, rallyTranslations, routeSpots, routes, routeTranslations, routeVideoHistory, spots, spotRoutes, spotTranslations, stamps } from "../db/schema";
import { emptyTexts, flattenTexts, ROUTE_TEXT, SPOT_TEXT, splitTexts, type Texts } from "../db/translations";
import type { ContentStore, RouteRow, RouteSummaryRow, SpotRow } from "./content-types";
import { remembered } from "../uploads/photo-details";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Reader = Pick<Db, "select">;

/** The rows with their words (route_translations) joined in, in the flat shape the API uses. */
async function withRouteTexts(q: Reader, rows: (typeof routes.$inferSelect)[]): Promise<RouteRow[]> {
  const ids = rows.map((r) => r.id);
  const texts = ids.length ? await q.select().from(routeTranslations).where(inArray(routeTranslations.routeId, ids)) : [];
  const byRoute = flattenTexts(ROUTE_TEXT, texts, (t) => t.routeId);
  return rows.map((r) => {
    const t = byRoute.get(r.id) ?? emptyTexts(ROUTE_TEXT);
    return {
      ...r,
      ...t,
      nameJa: t.nameJa ?? "",
      videoSubtitlesEn: texts.some((x) => x.routeId === r.id && x.locale === "en" && x.videoSubtitles),
      prefecture: r.prefecture as RouteRow["prefecture"],
      walkStyle: r.walkStyle as RouteRow["walkStyle"],
      technicalLevel: r.technicalLevel as RouteRow["technicalLevel"],
      geometry: (r.geometry ?? null) as RouteRow["geometry"],
    };
  });
}

async function withSpotTexts(q: Reader, rows: (typeof spots.$inferSelect)[]): Promise<SpotRow[]> {
  const ids = rows.map((s) => s.id);
  const texts = ids.length ? await q.select().from(spotTranslations).where(inArray(spotTranslations.spotId, ids)) : [];
  const bySpot = flattenTexts(SPOT_TEXT, texts, (t) => t.spotId);
  return rows.map((s) => {
    const t = bySpot.get(s.id) ?? emptyTexts(SPOT_TEXT);
    return { ...s, ...t, nameJa: t.nameJa ?? "" };
  });
}
const routeFromDb = async (q: Reader, r: typeof routes.$inferSelect) => (await withRouteTexts(q, [r]))[0]!;
const spotFromDb = async (q: Reader, s: typeof spots.$inferSelect) => (await withSpotTexts(q, [s]))[0]!;

/**
 * Writes the given words, one row per language; fields left out keep their value. Update first, insert only
 * when the language has no row yet: an upsert would check the Japanese name rule against the partial insert
 * row (say, only a history) and fail. Callers have already locked the owner's row in the same transaction.
 */
async function saveRouteTexts(tx: Tx, routeId: string, texts: Texts<(typeof ROUTE_TEXT)[number]>) {
  for (const { locale, values } of texts) {
    const updated = await tx
      .update(routeTranslations)
      .set(values)
      .where(and(eq(routeTranslations.routeId, routeId), eq(routeTranslations.locale, locale)))
      .returning({ locale: routeTranslations.locale });
    if (updated.length === 0) await tx.insert(routeTranslations).values({ routeId, locale, ...values });
  }
}

/**
 * Every course has a rally of its own (the seed makes one for each of the 19), so a new course gets one too, in the same
 * transaction: otherwise a visitor could stamp a place of it and have no rally to see the stamp in. Published, like the
 * seed's; an admin can regroup, rename or unpublish it later.
 */
async function makeCourseRally(tx: Tx, actor: string, routeId: string, nameJa: string, nameEn: string | null) {
  const [last] = await tx.select({ m: max(rallies.sortOrder) }).from(rallies);
  const [made] = await tx
    .insert(rallies)
    .values({ kind: "course", sortOrder: (last?.m ?? 0) + 1, published: true })
    .returning({ id: rallies.id });
  await tx.insert(rallyTranslations).values({ rallyId: made!.id, locale: "ja", name: nameJa });
  if (nameEn) await tx.insert(rallyTranslations).values({ rallyId: made!.id, locale: "en", name: nameEn });
  await tx.insert(rallyRoutes).values({ rallyId: made!.id, routeId, position: 1 });
  await writeAudit(tx, { actorUserId: actor, action: "rally.create", targetId: made!.id });
}

/** The English video's subtitle flag lives in the English translation row beside its video link (not a word, so it is written apart from the texts). */
async function saveEnglishSubtitles(tx: Tx, routeId: string, value: boolean | undefined) {
  if (value === undefined) return;
  const updated = await tx
    .update(routeTranslations)
    .set({ videoSubtitles: value })
    .where(and(eq(routeTranslations.routeId, routeId), eq(routeTranslations.locale, "en")))
    .returning({ locale: routeTranslations.locale });
  if (updated.length === 0 && value) await tx.insert(routeTranslations).values({ routeId, locale: "en", videoSubtitles: value });
}

async function saveSpotTexts(tx: Tx, spotId: string, texts: Texts<(typeof SPOT_TEXT)[number]>) {
  for (const { locale, values } of texts) {
    const updated = await tx
      .update(spotTranslations)
      .set(values)
      .where(and(eq(spotTranslations.spotId, spotId), eq(spotTranslations.locale, locale)))
      .returning({ locale: spotTranslations.locale });
    if (updated.length === 0) await tx.insert(spotTranslations).values({ spotId, locale, ...values });
  }
}

/**
 * The editor sends back the updatedAt it loaded. A JavaScript Date keeps milliseconds, the database keeps
 * microseconds, so compare at millisecond precision or every save would look like a conflict.
 */
const sameInstant = (column: typeof routes.updatedAt | typeof spots.updatedAt, expected: Date) =>
  sql`date_trunc('milliseconds', ${column}) = ${expected.toISOString()}::timestamptz`;

export function createDrizzleContentStore(db: Db): ContentStore {
  // Two admins adding at once would both read the same max: the lock makes the second wait until the first commits.
  const lockOrder = (tx: Tx, key: string) => tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
  async function nextRouteOrder(tx: Tx): Promise<number> {
    await lockOrder(tx, "routes.sort_order");
    const [row] = await tx.select({ m: max(routes.sortOrder) }).from(routes);
    return (row?.m ?? 0) + 1;
  }
  async function nextSpotOrder(tx: Tx, routeId: string): Promise<number> {
    await lockOrder(tx, `spots.sort_order.${routeId}`);
    const [row] = await tx.select({ m: max(spots.sortOrder) }).from(spots).where(eq(spots.routeId, routeId));
    return (row?.m ?? 0) + 1;
  }

  return {
    async listRoutes() {
      // Without the legs (the editor's own copy of the line): the lists only need the line, and legs would double it.
      const rows = await db
        .select({ ...getTableColumns(routes), geometry: sql<(typeof routes.$inferSelect)["geometry"]>`${routes.geometry} - 'legs'`.as("geometry") })
        .from(routes)
        .orderBy(asc(routes.sortOrder));
      const counts = await db
        .select({
          routeId: routeSpots.routeId,
          // Waypoints with a stamp and the route's other waypoints are counted apart (a place shared with this course counts here too).
          total: sql<number>`count(*) filter (where ${spots.stampable})`.mapWith(Number),
          // An info-only place gives no stamp, so it never opens a 準備中 course.
          published: sql<number>`count(*) filter (where ${spots.published} and ${spots.stampable} and ${spots.status} <> 'info')`.mapWith(Number),
          points: sql<number>`count(*) filter (where not ${spots.stampable})`.mapWith(Number),
        })
        .from(routeSpots)
        .innerJoin(spots, eq(spots.id, routeSpots.spotId))
        .groupBy(routeSpots.routeId);
      const byRoute = new Map(counts.map((c) => [c.routeId, c]));
      return (await withRouteTexts(db, rows)).map<RouteSummaryRow>((r) => ({
        ...r,
        spotCount: byRoute.get(r.id)?.total ?? 0,
        publishedSpotCount: byRoute.get(r.id)?.published ?? 0,
        pointCount: byRoute.get(r.id)?.points ?? 0,
      }));
    },

    async listForAttention() {
      // Four small reads however many routes there are, and the line is only asked whether it exists.
      const rows = await db
        .select({ id: routes.id, hasLine: sql<boolean>`${routes.geometry} is not null`, lineVerified: routes.lineVerified, photoUrl: routes.photoUrl })
        .from(routes)
        .orderBy(asc(routes.sortOrder));
      const places = await db
        .select({ id: spots.id, routeId: spots.routeId, photoUrl: spots.photoUrl, photos: spots.photos, lat: spots.lat, positionVerified: spots.positionVerified, published: spots.published })
        .from(spots)
        .orderBy(asc(spots.sortOrder));
      const routeNames = await db.select({ id: routeTranslations.routeId, locale: routeTranslations.locale, name: routeTranslations.name }).from(routeTranslations).where(inArray(routeTranslations.locale, ["ja", "en"]));
      const spotNames = await db.select({ id: spotTranslations.spotId, locale: spotTranslations.locale, name: spotTranslations.name }).from(spotTranslations).where(inArray(spotTranslations.locale, ["ja", "en"]));
      const named = <T extends { id: string }>(row: T, names: typeof routeNames) => ({
        ...row,
        nameJa: names.find((n) => n.id === row.id && n.locale === "ja")?.name ?? "",
        nameEn: names.find((n) => n.id === row.id && n.locale === "en")?.name ?? null,
      });
      return rows.map((r) => ({ ...named(r, routeNames), spots: places.filter((s) => s.routeId === r.id).map((s) => named(s, spotNames)) }));
    },

    async getRoute(id) {
      const [route] = await db.select().from(routes).where(eq(routes.id, id)).limit(1);
      if (!route) return null;
      const list = await db.select().from(spots).where(eq(spots.routeId, id)).orderBy(asc(spots.sortOrder));
      const links = await db
        .select({ spot: spots, position: spotRoutes.position })
        .from(spotRoutes)
        .innerJoin(spots, eq(spots.id, spotRoutes.spotId))
        .where(eq(spotRoutes.routeId, id))
        .orderBy(asc(spotRoutes.position), asc(spotRoutes.createdAt));
      const lent = list.length
        ? await db.select({ spotId: spotRoutes.spotId, routeId: spotRoutes.routeId }).from(spotRoutes).where(inArray(spotRoutes.spotId, list.map((s) => s.id))).orderBy(asc(spotRoutes.createdAt))
        : [];
      const sharedWith: Record<string, string[]> = {};
      for (const l of lent) (sharedWith[l.spotId] ??= []).push(l.routeId);
      const texts = await withSpotTexts(db, [...list, ...links.map((l) => l.spot)]);
      const own = texts.slice(0, list.length);
      const shared = texts.slice(list.length).map((spot, i) => ({ ...spot, position: links[i]!.position }));
      return { route: await routeFromDb(db, route), spots: own, shared, sharedWith };
    },

    async getSpot(id) {
      const [s] = await db.select().from(spots).where(eq(spots.id, id)).limit(1);
      return s ? spotFromDb(db, s) : null;
    },

    async adminOnlyRouteIds() {
      return new Set((await db.select({ id: routes.id }).from(routes).where(eq(routes.adminOnly, true))).map((r) => r.id));
    },

    async draftRouteIds() {
      return new Set((await db.select({ id: routes.id }).from(routes).where(eq(routes.published, false))).map((r) => r.id));
    },

    async listPublishedSpots() {
      return withSpotTexts(db, await db.select().from(spots).where(eq(spots.published, true)));
    },

    async spotsInBox(box, limit) {
      const rows = await db
        .select()
        .from(spots)
        .where(and(between(spots.lat, box.south, box.north), between(spots.lng, box.west, box.east)))
        .orderBy(asc(spots.id))
        .limit(limit);
      if (rows.length === 0) return [];
      const links = await db.select({ spotId: spotRoutes.spotId, routeId: spotRoutes.routeId }).from(spotRoutes).where(inArray(spotRoutes.spotId, rows.map((r) => r.id)));
      return (await withSpotTexts(db, rows)).map((s) => ({ ...s, alsoOn: links.filter((l) => l.spotId === s.id).map((l) => l.routeId) }));
    },

    async createRoute(actor, input) {
      const { videoSubtitlesEn, ...fields } = input;
      const { rest, texts } = splitTexts(ROUTE_TEXT, fields);
      return db.transaction(async (tx) => {
        const [row] = await tx
          .insert(routes)
          .values({ ...rest, sortOrder: await nextRouteOrder(tx) })
          .returning();
        await saveRouteTexts(tx, row!.id, texts);
        await saveEnglishSubtitles(tx, row!.id, videoSubtitlesEn);
        await writeAudit(tx, { actorUserId: actor, action: "route.create", targetId: row!.id });
        await makeCourseRally(tx, actor, row!.id, fields.nameJa, fields.nameEn ?? null);
        return remembered(tx, await routeFromDb(tx, row!));
      });
    },

    async updateRoute(actor, id, expected, input) {
      const { videoSubtitlesEn, ...changes } = input;
      const { rest, texts } = splitTexts(ROUTE_TEXT, changes);
      return db.transaction(async (tx) => {
        // A video link that is replaced or removed is kept, so it can be put back.
        if (rest.videoUrl !== undefined) {
          const [before] = await tx.select({ videoUrl: routes.videoUrl }).from(routes).where(eq(routes.id, id)).limit(1);
          if (before?.videoUrl && before.videoUrl !== rest.videoUrl) await tx.insert(routeVideoHistory).values({ routeId: id, videoUrl: before.videoUrl });
        }
        const [row] = await tx
          .update(routes)
          .set({ ...rest, updatedAt: sql`clock_timestamp()` })
          .where(and(eq(routes.id, id), sameInstant(routes.updatedAt, expected)))
          .returning();
        if (!row) {
          const [exists] = await tx.select({ id: routes.id }).from(routes).where(eq(routes.id, id)).limit(1);
          return exists ? "conflict" : null;
        }
        await saveRouteTexts(tx, id, texts);
        await saveEnglishSubtitles(tx, id, videoSubtitlesEn);
        await writeAudit(tx, { actorUserId: actor, action: "route.update", targetId: id });
        return remembered(tx, await routeFromDb(tx, row));
      });
    },

    async videoHistory(routeId, limit) {
      const rows = await db.select({ url: routeVideoHistory.videoUrl }).from(routeVideoHistory).where(eq(routeVideoHistory.routeId, routeId)).orderBy(desc(routeVideoHistory.replacedAt)).limit(limit * 3);
      return [...new Set(rows.map((r) => r.url))].slice(0, limit);
    },

    async setRoutePublished(actor, id, expected, published) {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .update(routes)
          .set({ published, updatedAt: sql`clock_timestamp()` })
          // Only the version the editor saw: a course saved by someone else since then is not published unseen.
          .where(and(eq(routes.id, id), sameInstant(routes.updatedAt, expected)))
          .returning();
        if (!row) {
          const [exists] = await tx.select({ id: routes.id }).from(routes).where(eq(routes.id, id)).limit(1);
          return exists ? "conflict" : null;
        }
        await writeAudit(tx, { actorUserId: actor, action: published ? "route.publish" : "route.unpublish", targetId: id });
        return routeFromDb(tx, row);
      });
    },

    async reorderRoutes(actor, ids) {
      return db.transaction(async (tx) => {
        const all = await tx.select({ id: routes.id }).from(routes);
        if (ids.length !== all.length || new Set(ids).size !== ids.length || !all.every((r) => ids.includes(r.id))) return false;
        for (const [i, id] of ids.entries()) await tx.update(routes).set({ sortOrder: i + 1 }).where(eq(routes.id, id));
        await writeAudit(tx, { actorUserId: actor, action: "route.reorder", targetId: null });
        return true;
      });
    },

    async deleteRoute(actor, id, withPlaces = false) {
      return db.transaction(async (tx) => {
        const [exists] = await tx.select({ id: routes.id, adminOnly: routes.adminOnly }).from(routes).where(eq(routes.id, id)).limit(1);
        if (!exists) return "not_found";
        const ownSpots = await tx.select({ id: spots.id }).from(spots).where(eq(spots.routeId, id));
        // Only a test course (管理者だけに表示) may go with its waypoints (2026-12-07, user).
        if (ownSpots.length > 0 && !(withPlaces && exists.adminOnly)) return "has_places";
        for (const { id: spotId } of ownSpots) {
          const [extra] = await tx.select().from(spotRoutes).where(and(eq(spotRoutes.spotId, spotId), ne(spotRoutes.routeId, id))).orderBy(asc(spotRoutes.createdAt)).limit(1);
          if (extra) {
            // Also on another course: that course becomes its home, at the place it already had there.
            await lockOrder(tx, `spots.sort_order.${extra.routeId}`);
            await tx.update(spots).set({ sortOrder: sql`${spots.sortOrder} + 1` }).where(and(eq(spots.routeId, extra.routeId), gt(spots.sortOrder, extra.position)));
            await tx.update(spotRoutes).set({ position: sql`${spotRoutes.position} + 1` }).where(and(eq(spotRoutes.routeId, extra.routeId), gt(spotRoutes.position, extra.position)));
            await tx.delete(spotRoutes).where(and(eq(spotRoutes.spotId, spotId), eq(spotRoutes.routeId, extra.routeId)));
            // Back to 下書き, so a waypoint hidden with the test course is not suddenly public there (2026-12-07, user).
            await tx.update(spots).set({ routeId: extra.routeId, sortOrder: extra.position + 1, published: false }).where(eq(spots.id, spotId));
            await writeAudit(tx, { actorUserId: actor, action: "spot.update", targetId: spotId });
          } else {
            // On this course alone: it goes, with its (test) stamps.
            await tx.delete(stamps).where(eq(stamps.spotId, spotId));
            await tx.delete(spots).where(eq(spots.id, spotId));
            await writeAudit(tx, { actorUserId: actor, action: "spot.delete", targetId: spotId });
          }
        }
        // Its place in rallies of courses (rally_routes) goes by cascade. The rally made for it alone goes too, unless
        // someone has finished it; a rally an admin grouped with other courses stays.
        const own = await tx.select({ id: rallyRoutes.rallyId }).from(rallyRoutes).where(eq(rallyRoutes.routeId, id));
        for (const { id: rallyId } of own) {
          const [members] = await tx.select({ n: count() }).from(rallyRoutes).where(eq(rallyRoutes.rallyId, rallyId));
          const [done] = await tx.select({ n: count() }).from(rallyCompletions).where(eq(rallyCompletions.rallyId, rallyId));
          if (members?.n === 1 && done?.n === 0) await tx.delete(rallies).where(eq(rallies.id, rallyId));
        }
        await tx.delete(routes).where(eq(routes.id, id));
        await writeAudit(tx, { actorUserId: actor, action: "route.delete", targetId: id });
        return "ok";
      });
    },

    async createSpot(actor, routeId, fields) {
      const { rest, texts } = splitTexts(SPOT_TEXT, fields);
      return db.transaction(async (tx) => {
        const [route] = await tx.select({ id: routes.id }).from(routes).where(eq(routes.id, routeId)).limit(1);
        if (!route) return null;
        const [row] = await tx
          .insert(spots)
          .values({ ...rest, routeId, sortOrder: await nextSpotOrder(tx, routeId) })
          .returning();
        await saveSpotTexts(tx, row!.id, texts);
        // A stamp place counts in its course (spots.route_id) and so in every rally of courses holding it; a rally of
        // places gets it only when an admin adds it there.
        await writeAudit(tx, { actorUserId: actor, action: "spot.create", targetId: row!.id });
        return remembered(tx, await spotFromDb(tx, row!));
      });
    },

    async updateSpot(actor, id, expected, changes) {
      const { rest, texts } = splitTexts(SPOT_TEXT, changes);
      return db.transaction(async (tx) => {
        const [before] = await tx.select({ status: spots.status, stampable: spots.stampable, routeId: spots.routeId }).from(spots).where(eq(spots.id, id)).limit(1);
        if (!before) return null;
        const statusChanged = changes.status !== undefined && changes.status !== before.status;
        const switchedOff = changes.stampable === false && before.stampable;
        if (switchedOff) {
          // A place visitors have stamped stays a stamp place.
          const [n] = await tx.select({ n: count() }).from(stamps).where(eq(stamps.spotId, id));
          if ((n?.n ?? 0) > 0) return "has_stamps";
        }
        const [row] = await tx
          .update(spots)
          .set({ ...rest, updatedAt: sql`clock_timestamp()`, ...(statusChanged ? { statusUpdatedAt: sql`clock_timestamp()` } : {}) })
          .where(and(eq(spots.id, id), sameInstant(spots.updatedAt, expected)))
          .returning();
        if (!row) return "conflict";
        await saveSpotTexts(tx, id, texts);
        // A waypoint without a stamp leaves every rally of places (its course stops counting it by itself).
        if (switchedOff) await tx.delete(rallySpots).where(eq(rallySpots.spotId, id));
        await writeAudit(tx, { actorUserId: actor, action: "spot.update", targetId: id });
        if (statusChanged) await writeAudit(tx, { actorUserId: actor, action: "spot.status.change", targetId: id });
        return remembered(tx, await spotFromDb(tx, row));
      });
    },

    async setPublished(actor, id, published) {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .update(spots)
          // Publishing is the check of position and permission (2026-12-07), so it sets both; the table's CHECKs still hold.
          .set({ published, ...(published ? { positionVerified: true, permissionConfirmed: true } : {}), updatedAt: sql`clock_timestamp()` })
          .where(
            and(
              eq(spots.id, id),
              eq(spots.published, !published),
              // Publishing re-checks the rules in the same statement, so a place another admin moved a moment ago is not published.
              published
                ? and(
                    isNotNull(spots.lat),
                    isNotNull(spots.lng),
                    // The same rule as publishGap(): an info-only place needs its note.
                    or(
                      ne(spots.status, "info"),
                      sql`exists (select 1 from ${spotTranslations} where ${spotTranslations.spotId} = ${spots.id} and ${spotTranslations.locale} = 'ja' and btrim(coalesce(${spotTranslations.statusNote}, '')) <> '')`,
                    ),
                  )
                : undefined,
            ),
          )
          .returning();
        if (!row) {
          // Missing, or already in that state: nothing to record.
          const [cur] = await tx.select().from(spots).where(eq(spots.id, id)).limit(1);
          return cur ? spotFromDb(tx, cur) : null;
        }
        await writeAudit(tx, { actorUserId: actor, action: published ? "spot.publish" : "spot.unpublish", targetId: id });
        return spotFromDb(tx, row);
      });
    },

    async routeHistory(routeId, limit) {
      return db
        .select({ id: auditLog.id, action: auditLog.action, targetType: auditLog.targetType, targetId: auditLog.targetId, actorUserId: auditLog.actorUserId, createdAt: auditLog.createdAt })
        .from(auditLog)
        .where(or(eq(auditLog.targetId, routeId), sql`${auditLog.targetId} in (select ${spots.id}::text from ${spots} where ${spots.routeId} = ${routeId})`))
        .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
        .limit(limit);
    },

    async unpublishRouteSpots(actor, routeId) {
      return db.transaction(async (tx) => {
        const [route] = await tx.select({ id: routes.id }).from(routes).where(eq(routes.id, routeId)).limit(1);
        if (!route) return null;
        const rows = await tx
          .update(spots)
          .set({ published: false, updatedAt: sql`clock_timestamp()` })
          .where(and(eq(spots.routeId, routeId), eq(spots.published, true)))
          .returning();
        for (const row of rows) await writeAudit(tx, { actorUserId: actor, action: "spot.unpublish", targetId: row.id });
        return withSpotTexts(tx, rows);
      });
    },

    async deleteSpot(actor, id) {
      return db.transaction(async (tx) => {
        const [exists] = await tx.select({ id: spots.id }).from(spots).where(eq(spots.id, id)).limit(1);
        if (!exists) return "not_found";
        // Only a stamp a visitor still holds keeps the place; revoked ones count for nothing and go with it.
        const [n] = await tx.select({ n: count() }).from(stamps).where(and(eq(stamps.spotId, id), isNull(stamps.revokedAt)));
        if ((n?.n ?? 0) > 0) return "has_stamps";
        await tx.delete(stamps).where(eq(stamps.spotId, id));
        await tx.delete(spots).where(eq(spots.id, id)); // its rally links go by cascade
        await writeAudit(tx, { actorUserId: actor, action: "spot.delete", targetId: id });
        return "ok";
      });
    },

    async shareSpot(actor, spotId, routeId, position) {
      return db.transaction(async (tx) => {
        const [spot] = await tx.select({ routeId: spots.routeId }).from(spots).where(eq(spots.id, spotId)).limit(1);
        const [route] = await tx.select({ id: routes.id }).from(routes).where(eq(routes.id, routeId)).limit(1);
        if (!spot || !route) return "not_found";
        if (spot.routeId === routeId) return "same_route";
        await tx.insert(spotRoutes).values({ spotId, routeId, position }).onConflictDoUpdate({ target: [spotRoutes.spotId, spotRoutes.routeId], set: { position } });
        await writeAudit(tx, { actorUserId: actor, action: "spot.share", targetId: spotId });
        return "ok";
      });
    },

    async unshareSpot(actor, spotId, routeId) {
      return db.transaction(async (tx) => {
        const gone = await tx.delete(spotRoutes).where(and(eq(spotRoutes.spotId, spotId), eq(spotRoutes.routeId, routeId))).returning({ id: spotRoutes.spotId });
        if (gone.length === 0) return false;
        await writeAudit(tx, { actorUserId: actor, action: "spot.unshare", targetId: spotId });
        return true;
      });
    },

    async reorderSpots(actor, routeId, ids) {
      return db.transaction(async (tx) => {
        const cur = await tx.select({ id: spots.id }).from(spots).where(eq(spots.routeId, routeId));
        if (ids.length !== cur.length || new Set(ids).size !== ids.length || !cur.every((s) => ids.includes(s.id))) return false;
        for (const [i, id] of ids.entries()) await tx.update(spots).set({ sortOrder: i + 1 }).where(eq(spots.id, id));
        await writeAudit(tx, { actorUserId: actor, action: "spot.reorder", targetId: routeId });
        return true;
      });
    },
  };
}
