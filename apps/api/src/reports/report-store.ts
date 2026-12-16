import { and, count, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { spotTranslations, spots, stamps, users } from "../db/schema";
import { SITE } from "../lib/site";
import type { ReportStore } from "./report";

export function createDrizzleReportStore(db: Db): ReportStore {
  // The zone is a bound parameter, so group by position (see dashboard-store.ts).
  const month = (column: typeof stamps.createdAt | typeof users.createdAt) => sql<string>`to_char(timezone(${SITE.timeZone}, ${column}), 'YYYY-MM')`;
  const participants = eq(users.role, "participant");
  const jaName = and(eq(spotTranslations.spotId, spots.id), eq(spotTranslations.locale, "ja"));
  return {
    ages: () => db.select({ key: users.ageRange, users: count() }).from(users).where(participants).groupBy(users.ageRange),
    genders: () => db.select({ key: users.gender, users: count() }).from(users).where(participants).groupBy(users.gender),
    signupsByMonth: () => db.select({ month: month(users.createdAt), users: count() }).from(users).where(participants).groupBy(sql`1`),
    stampsBySpotMonth: () =>
      db
        .select({ spotId: stamps.spotId, name: spotTranslations.name, month: month(stamps.createdAt), stamps: count() })
        .from(stamps)
        .innerJoin(spots, eq(stamps.spotId, spots.id))
        .leftJoin(spotTranslations, jaName)
        .where(isNull(stamps.revokedAt))
        .groupBy(sql`1, 2, 3`),
    spotNames: () => db.select({ id: spots.id, name: spotTranslations.name }).from(spots).leftJoin(spotTranslations, jaName),
  };
}
