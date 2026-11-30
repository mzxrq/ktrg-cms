import type { AuthUser } from "./user";
import type { SessionStore } from "./session-service";

/** In-memory store for tests and manual checks. `users` is the same map the OTP memory store fills. */
export function createMemorySessionStore(users: Map<string, AuthUser>) {
  const rows: {
    id: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    absoluteExpiresAt: Date;
    lastSeenAt: Date;
    lastLoginAt: Date;
    staffCheckedUntil: Date | null;
    rotatedAt: Date;
    previousTokenHash: string | null;
    deviceLabel: string | null;
  }[] = [];
  let nextId = 1;

  const store: SessionStore = {
    async create({ userId, tokenHash, expiresAt, absoluteExpiresAt, now, lastLoginAt, staffCheckedUntil, deviceLabel }) {
      // UUIDs, as the database gives: the routes take session ids as UUIDs.
      rows.push({ id: `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`, userId, tokenHash, expiresAt, absoluteExpiresAt, lastSeenAt: now, lastLoginAt, staffCheckedUntil, rotatedAt: now, previousTokenHash: null, deviceLabel });
    },
    async list(userId, now) {
      return rows
        .filter((r) => r.userId === userId && r.expiresAt > now && r.absoluteExpiresAt > now)
        .sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime())
        .map(({ id, deviceLabel, lastSeenAt }) => ({ id, deviceLabel, lastSeenAt }));
    },
    async removeOne(userId, sessionId) {
      const i = rows.findIndex((r) => r.id === sessionId && r.userId === userId);
      if (i < 0) return false;
      rows.splice(i, 1);
      return true;
    },
    async find(tokenHash) {
      const row = rows.find((r) => r.tokenHash === tokenHash || r.previousTokenHash === tokenHash);
      if (!row) return null;
      const user = [...users.values()].find((u) => u.id === row.userId);
      if (!user) return null;
      const { id, expiresAt, absoluteExpiresAt, lastLoginAt, staffCheckedUntil, rotatedAt } = row;
      return { session: { id, expiresAt, absoluteExpiresAt, lastLoginAt, staffCheckedUntil, rotatedAt, rotating: row.previousTokenHash !== null, viaPrevious: row.previousTokenHash === tokenHash }, user };
    },
    async touch(id, lastSeenAt, expiresAt) {
      const row = rows.find((r) => r.id === id);
      if (row) Object.assign(row, { lastSeenAt, expiresAt });
    },
    async rotate(id, tokenHash, at, notAfter) {
      const row = rows.find((r) => r.id === id);
      if (!row || row.rotatedAt > notAfter) return false;
      Object.assign(row, { previousTokenHash: row.previousTokenHash ?? row.tokenHash, tokenHash, rotatedAt: at });
      return true;
    },
    async settle(id) {
      const row = rows.find((r) => r.id === id);
      if (row) row.previousTokenHash = null;
    },
    async remove(tokenHash) {
      const i = rows.findIndex((r) => r.tokenHash === tokenHash || r.previousTokenHash === tokenHash);
      if (i !== -1) rows.splice(i, 1);
    },
    async markFresh(id, at, staffCheckedUntil) {
      const row = rows.find((r) => r.id === id);
      if (!row) return;
      row.lastLoginAt = at;
      if (!row.staffCheckedUntil || row.staffCheckedUntil < staffCheckedUntil) row.staffCheckedUntil = staffCheckedUntil;
    },
    async keepStaffCheck(id, until) {
      const row = rows.find((r) => r.id === id);
      if (row) row.staffCheckedUntil = until;
    },
    async removeAll(userId) {
      for (let i = rows.length - 1; i >= 0; i--) if (rows[i]!.userId === userId) rows.splice(i, 1);
    },
    async removeOthers(userId, keepSessionId) {
      for (let i = rows.length - 1; i >= 0; i--) if (rows[i]!.userId === userId && rows[i]!.id !== keepSessionId) rows.splice(i, 1);
    },
  };

  return { store, rows };
}
