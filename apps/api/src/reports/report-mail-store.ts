import { and, eq, gt, isNotNull, isNull } from "drizzle-orm";
import type { Db } from "../db/client";
import { reportMailings, users } from "../db/schema";
import type { ReportMailStore } from "./report-mail";

export function createDrizzleReportMailStore(db: Db): ReportMailStore {
  return {
    async subscribed(userId) {
      const [row] = await db.select({ on: users.reportEmail }).from(users).where(eq(users.id, userId)).limit(1);
      return row?.on ?? false;
    },
    async setSubscribed(userId, on) {
      await db.update(users).set({ reportEmail: on, updatedAt: new Date() }).where(eq(users.id, userId));
    },
    // The role is read at sending time: someone who is no longer an admin gets nothing, whatever they once chose.
    async subscribers() {
      const rows = await db
        .select({ email: users.email, locale: users.locale })
        .from(users)
        .where(and(eq(users.reportEmail, true), eq(users.role, "admin"), isNotNull(users.email), isNull(users.deletionRequestedAt)));
      return rows.flatMap((r) => (r.email ? [{ email: r.email, locale: r.locale }] : []));
    },
    async mailing(month) {
      const [row] = await db.select({ printedAt: reportMailings.printedAt, sentAt: reportMailings.sentAt }).from(reportMailings).where(eq(reportMailings.month, month)).limit(1);
      return row ?? null;
    },
    async savePrintToken(month, hash, expiresAt) {
      await db
        .insert(reportMailings)
        .values({ month, printTokenHash: hash, printTokenExpiresAt: expiresAt })
        .onConflictDoUpdate({ target: reportMailings.month, set: { printTokenHash: hash, printTokenExpiresAt: expiresAt, printedAt: null } });
    },
    // One statement: two requests with the same link cannot both use it.
    async takePrintToken(hash, now) {
      const [row] = await db
        .update(reportMailings)
        .set({ printTokenHash: null, printTokenExpiresAt: null, printedAt: now })
        .where(and(eq(reportMailings.printTokenHash, hash), gt(reportMailings.printTokenExpiresAt, now)))
        .returning({ month: reportMailings.month });
      return row?.month ?? null;
    },
    async markSent(month, at) {
      await db.update(reportMailings).set({ sentAt: at }).where(eq(reportMailings.month, month));
    },
  };
}
