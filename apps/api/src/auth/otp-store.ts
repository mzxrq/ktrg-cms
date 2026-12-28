import { and, desc, eq, gt, isNull, lt, ne, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { writeAudit } from "../audit/audit-store";
import { auditLog, otpCodes, users } from "../db/schema";
import type { AuthUser } from "./user";
import type { OtpStore } from "./otp-service";

export function createDrizzleOtpStore(db: Db): OtpStore {
  return {
    async latest(email) {
      const [row] = await db
        .select({
          id: otpCodes.id,
          codeHash: otpCodes.codeHash,
          expiresAt: otpCodes.expiresAt,
          attempts: otpCodes.attempts,
          usedAt: otpCodes.usedAt,
        })
        .from(otpCodes)
        .where(eq(otpCodes.email, email))
        .orderBy(desc(otpCodes.expiresAt))
        .limit(1);
      return row ?? null;
    },

    async insert(row) {
      await db.insert(otpCodes).values(row);
    },

    async insertUnlessRecent(row, recent, staffCap) {
      return db.transaction(async (tx) => {
        // One request at a time per email: without the lock, two parallel ones both see no recent code and both add one.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`otp.${row.email}`}))`);
        const [recentOne] = await tx.select({ id: otpCodes.id }).from(otpCodes).where(and(eq(otpCodes.email, row.email), gt(otpCodes.expiresAt, recent))).limit(1);
        if (recentOne) return false;
        const [staff] = await tx.select({ id: users.id }).from(users).where(and(sql`lower(${users.email}) = ${row.email}`, ne(users.role, "participant"))).limit(1);
        if ((staff || staffCap.listed) && (await tx.$count(otpCodes, and(eq(otpCodes.email, row.email), gt(otpCodes.expiresAt, staffCap.since)))) >= staffCap.max) return false;
        await tx.insert(otpCodes).values(row);
        return true;
      });
    },

    async pruneExpired(before) {
      await db.delete(otpCodes).where(lt(otpCodes.expiresAt, before));
    },

    async consumeAttempt(id, max) {
      const rows = await db
        .update(otpCodes)
        .set({ attempts: sql`${otpCodes.attempts} + 1` })
        .where(and(eq(otpCodes.id, id), isNull(otpCodes.usedAt), lt(otpCodes.attempts, max)))
        .returning({ id: otpCodes.id });
      return rows.length === 1;
    },

    async markUsed(id, at) {
      const rows = await db
        .update(otpCodes)
        .set({ usedAt: at })
        .where(and(eq(otpCodes.id, id), isNull(otpCodes.usedAt)))
        .returning({ id: otpCodes.id });
      return rows.length === 1;
    },

    async findOrCreateUser(email, profile) {
      // The unique index is on lower(email); do nothing if the user already exists
      // (an existing account keeps its own name, origin and language).
      await db
        .insert(users)
        .values({ email, displayName: profile?.displayName, origin: profile?.origin, originPlace: profile?.originPlace, locale: profile?.locale })
        .onConflictDoNothing();
      const [user] = await db
        .select({ id: users.id, email: users.email, role: users.role, locale: users.locale })
        .from(users)
        .where(sql`lower(${users.email}) = ${email}`)
        .limit(1);
      if (!user) throw new Error("user lookup failed after insert");
      return user satisfies AuthUser;
    },

    async setUserEmail(userId, email) {
      // The unique index on lower(email) decides a race between two accounts; the loser's insert throws.
      return db
        .transaction(async (tx) => {
          const changed = await tx
            .update(users)
            .set({ email, updatedAt: sql`now()` })
            .where(and(eq(users.id, userId), isNull(users.email)))
            .returning({ id: users.id });
          if (changed.length === 0) return false;
          await writeAudit(tx, { actorUserId: userId, action: "email.add", targetId: userId });
          return true;
        })
        .catch((err: unknown) => {
          // Postgres 23505 = unique_violation (drizzle may wrap it in `cause`).
          const code = (err as { code?: string; cause?: { code?: string } }).code ?? (err as { cause?: { code?: string } }).cause?.code;
          if (code === "23505") return false;
          throw err;
        });
    },

    async promoteToAdmin(userId) {
      return db.transaction(async (tx) => {
        // An admin has set this account's role on the users screen: that choice wins over ADMIN_EMAILS.
        const [set] = await tx
          .select({ id: auditLog.id })
          .from(auditLog)
          .where(and(eq(auditLog.targetType, "user"), eq(auditLog.targetId, userId), eq(auditLog.action, "user.role.change")))
          .limit(1);
        if (set) return false;
        // Only a real change counts, so two parallel logins write one audit row, not two. And only while the site has no
        // admin: ADMIN_EMAILS bootstraps the first one (CLAUDE.md); after that roles are an admin's choice, so a demoted
        // person whose account was deleted and made again is not promoted back.
        const changed = await tx
          .update(users)
          .set({ role: "admin", updatedAt: sql`now()` })
          .where(and(eq(users.id, userId), ne(users.role, "admin"), sql`not exists (select 1 from ${users} as other where other.role = 'admin')`))
          .returning({ id: users.id });
        if (changed.length === 0) return false;
        // The account promoted itself by proving it owns a listed mailbox. Same transaction:
        // the role change and its audit row commit or roll back together.
        await writeAudit(tx, { actorUserId: userId, action: "user.role.bootstrap_admin", targetId: userId });
        return true;
      });
    },
  };
}
