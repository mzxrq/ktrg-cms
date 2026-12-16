import { and, asc, count, eq, gte, isNull, lt, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { reportSettings, routeTranslations, spotTranslations, stamps, users, visitCounts, visitEvents, visitMonthly } from "../db/schema";
import type { Count, EventDimension, ReportStore, StoredEmailSettings } from "./report-service";

const SETTINGS_KEY = "email";
const sentKey = (month: string) => `sent:${month}`;

export function createDrizzleReportStore(db: Db): ReportStore {
  const grouped = async (column: typeof users.ageRange | typeof users.gender | typeof users.foundVia): Promise<Count[]> => {
    const value = sql<string>`coalesce(${column}::text, 'not_answered')`;
    return db.select({ value, n: count() }).from(users).groupBy(value).orderBy(value);
  };
  return {
    async events(from, to, after, limit) {
      return db
        .select()
        .from(visitEvents)
        .where(and(gte(visitEvents.at, from), lt(visitEvents.at, to), after ? sql`(${visitEvents.at}, ${visitEvents.id}) > (${after.at.toISOString()}::timestamptz, ${after.id}::uuid)` : undefined))
        .orderBy(asc(visitEvents.at), asc(visitEvents.id))
        .limit(limit);
    },
    async eventCounts(fromMonth, toMonth) {
      const rows = await db.execute<{ month: string; dimension: EventDimension; value: string; n: number }>(sql`
        select month, dimension, value, sum(n)::int as n from (
          select to_char(e.at at time zone 'Asia/Tokyo', 'YYYY-MM') as month, d.dimension, d.value, 1 as n
          from visit_events e
          cross join lateral (values ('device', e.device), ('os', e.os), ('browser', e.browser), ('visitor', case when e.entry then e.visitor else '' end)) as d(dimension, value)
          where d.value <> '' and e.at >= (${fromMonth} || '-01')::timestamp at time zone 'Asia/Tokyo' and e.at < ((${toMonth} || '-01')::timestamp + interval '1 month') at time zone 'Asia/Tokyo'
          union all
          select month, dimension, value, views from visit_monthly where month >= ${fromMonth} and month <= ${toMonth}
        ) x group by 1, 2, 3`);
      return [...rows];
    },
    async pageCounts(fromMonth, toMonth) {
      const month = sql<string>`to_char(${visitCounts.day}, 'YYYY-MM')`;
      return db
        .select({ month, path: visitCounts.path, views: sql<number>`sum(${visitCounts.views})::int` })
        .from(visitCounts)
        .where(sql`${month} >= ${fromMonth} and ${month} <= ${toMonth}`)
        .groupBy(sql`1`, visitCounts.path);
    },
    async names() {
      const routes = await db.select({ id: routeTranslations.routeId, name: routeTranslations.name }).from(routeTranslations).where(eq(routeTranslations.locale, "ja"));
      const spots = await db.select({ id: spotTranslations.spotId, name: spotTranslations.name }).from(spotTranslations).where(eq(spotTranslations.locale, "ja"));
      const map = (rows: { id: string; name: string | null }[]) => new Map(rows.flatMap((r) => (r.name ? [[r.id, r.name] as const] : [])));
      return { routes: map(routes), spots: map(spots) };
    },
    async userCounts() {
      const ageRanges = await grouped(users.ageRange);
      const genders = await grouped(users.gender);
      const foundVia = await grouped(users.foundVia);
      const year = sql<string>`to_char(${users.createdAt} at time zone 'Asia/Tokyo', 'YYYY')`;
      const signupYears = await db.select({ value: year, n: count() }).from(users).groupBy(year).orderBy(year);
      return { ageRanges, genders, foundVia, signupYears };
    },
    async totalsBetween(from, to) {
      const [u] = await db
        .select({ users: count(), newUsers: sql<number>`count(*) filter (where ${users.createdAt} >= ${from.toISOString()}::timestamptz)::int` })
        .from(users)
        .where(lt(users.createdAt, to));
      const [s] = await db
        .select({ n: count() })
        .from(stamps)
        .where(and(isNull(stamps.revokedAt), gte(stamps.createdAt, from), lt(stamps.createdAt, to)));
      return { users: u!.users, newUsers: u!.newUsers, stamps: s!.n };
    },
    async emailSettings() {
      const [row] = await db.select().from(reportSettings).where(eq(reportSettings.key, SETTINGS_KEY));
      return (row?.value as StoredEmailSettings | undefined) ?? null;
    },
    async saveEmailSettings(value) {
      await db.insert(reportSettings).values({ key: SETTINGS_KEY, value }).onConflictDoUpdate({ target: reportSettings.key, set: { value } });
    },
    async claimMonth(month) {
      const rows = await db.insert(reportSettings).values({ key: sentKey(month), value: true }).onConflictDoNothing().returning({ key: reportSettings.key });
      return rows.length === 1;
    },
    async releaseMonth(month) {
      await db.delete(reportSettings).where(eq(reportSettings.key, sentKey(month)));
    },
    async rollUp(before) {
      // One statement, so the delete and the totals happen together or not at all.
      const rows = await db.execute<{ n: number }>(sql`
        with gone as (delete from visit_events where at < ${before.toISOString()}::timestamptz returning *),
        saved as (
          insert into visit_monthly (month, dimension, value, views)
          select to_char(g.at at time zone 'Asia/Tokyo', 'YYYY-MM'), d.dimension, d.value, count(*)
          from gone g
          cross join lateral (values ('device', g.device), ('os', g.os), ('browser', g.browser), ('visitor', case when g.entry then g.visitor else '' end)) as d(dimension, value)
          where d.value <> ''
          group by 1, 2, 3
          on conflict (month, dimension, value) do update set views = visit_monthly.views + excluded.views
        )
        select count(*)::int as n from gone`);
      return rows[0]?.n ?? 0;
    },
  };
}
