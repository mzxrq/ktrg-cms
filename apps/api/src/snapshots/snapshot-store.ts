import { randomUUID } from "node:crypto";
import { and, desc, eq, lt, notInArray, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { itemSnapshots, users } from "../db/schema";

/** Why a copy was kept: the row before an edit (its history), or a deleted row (the trash). */
export type SnapshotReason = "edit" | "delete";

export interface SnapshotRow {
  id: string;
  listKey: string;
  itemId: string;
  reason: SnapshotReason;
  snapshot: Record<string, unknown>;
  /** The profile name of who made the change, read when shown (null once their account is gone). */
  actorName: string | null;
  createdAt: Date;
}

/** Newest edits kept per row, and how long the trash keeps a deleted row (the store prunes as it writes, no job). */
export const KEEP_EDITS = 30;
export const TRASH_DAYS = 30;

export interface SnapshotStore {
  record(listKey: string, itemId: string, reason: SnapshotReason, snapshot: Record<string, unknown>, actorUserId: string): Promise<void>;
  /** A row's earlier versions, newest first. */
  versions(listKey: string, itemId: string): Promise<SnapshotRow[]>;
  /** A list's deleted rows still in the trash, newest first. */
  trash(listKey: string): Promise<SnapshotRow[]>;
  get(id: string): Promise<SnapshotRow | null>;
  remove(id: string): Promise<void>;
}

const trashCutoff = (now: Date) => new Date(now.getTime() - TRASH_DAYS * 86_400_000);

export function createDrizzleSnapshotStore(db: Db, now: () => Date = () => new Date()): SnapshotStore {
  const columns = {
    id: itemSnapshots.id,
    listKey: itemSnapshots.listKey,
    itemId: itemSnapshots.itemId,
    reason: itemSnapshots.reason,
    snapshot: itemSnapshots.snapshot,
    actorName: users.displayName,
    createdAt: itemSnapshots.createdAt,
  };
  const read = () => db.select(columns).from(itemSnapshots).leftJoin(users, eq(users.id, itemSnapshots.actorUserId));
  const out = (r: { reason: string } & Omit<SnapshotRow, "reason">): SnapshotRow => ({ ...r, reason: r.reason as SnapshotReason });
  return {
    async record(listKey, itemId, reason, snapshot, actorUserId) {
      await db.transaction(async (tx) => {
        await tx.insert(itemSnapshots).values({ listKey, itemId, reason, snapshot, actorUserId });
        if (reason === "delete") {
          await tx.delete(itemSnapshots).where(and(eq(itemSnapshots.reason, "delete"), lt(itemSnapshots.createdAt, trashCutoff(now()))));
        } else {
          const keep = tx
            .select({ id: itemSnapshots.id })
            .from(itemSnapshots)
            .where(and(eq(itemSnapshots.listKey, listKey), eq(itemSnapshots.itemId, itemId), eq(itemSnapshots.reason, "edit")))
            .orderBy(desc(itemSnapshots.createdAt))
            .limit(KEEP_EDITS);
          await tx.delete(itemSnapshots).where(and(eq(itemSnapshots.listKey, listKey), eq(itemSnapshots.itemId, itemId), eq(itemSnapshots.reason, "edit"), notInArray(itemSnapshots.id, keep)));
        }
      });
    },
    async versions(listKey, itemId) {
      const rows = await read()
        .where(and(eq(itemSnapshots.listKey, listKey), eq(itemSnapshots.itemId, itemId), eq(itemSnapshots.reason, "edit")))
        .orderBy(desc(itemSnapshots.createdAt))
        .limit(KEEP_EDITS);
      return rows.map(out);
    },
    async trash(listKey) {
      const rows = await read()
        .where(and(eq(itemSnapshots.listKey, listKey), eq(itemSnapshots.reason, "delete"), sql`${itemSnapshots.createdAt} >= ${trashCutoff(now()).toISOString()}`))
        .orderBy(desc(itemSnapshots.createdAt))
        .limit(200);
      return rows.map(out);
    },
    async get(id) {
      const [row] = await read().where(eq(itemSnapshots.id, id)).limit(1);
      return row ? out(row) : null;
    },
    async remove(id) {
      await db.delete(itemSnapshots).where(eq(itemSnapshots.id, id));
    },
  };
}

/** In memory, for tests and the services built without a database. */
export function createMemorySnapshotStore(now: () => Date = () => new Date()): SnapshotStore {
  const rows: SnapshotRow[] = [];
  const newest = (a: SnapshotRow, b: SnapshotRow) => b.createdAt.getTime() - a.createdAt.getTime();
  return {
    async record(listKey, itemId, reason, snapshot) {
      // Each copy a moment after the last, so newest-first stays stable within one test.
      const at = new Date(Math.max(now().getTime(), (rows.at(-1)?.createdAt.getTime() ?? 0) + 1));
      rows.push({ id: randomUUID(), listKey, itemId, reason, snapshot, actorName: null, createdAt: at });
      const edits = rows.filter((r) => r.listKey === listKey && r.itemId === itemId && r.reason === "edit").sort(newest);
      for (const old of edits.slice(KEEP_EDITS)) rows.splice(rows.indexOf(old), 1);
    },
    async versions(listKey, itemId) {
      return rows.filter((r) => r.listKey === listKey && r.itemId === itemId && r.reason === "edit").sort(newest);
    },
    async trash(listKey) {
      return rows.filter((r) => r.listKey === listKey && r.reason === "delete" && r.createdAt >= trashCutoff(now())).sort(newest);
    },
    async get(id) {
      return rows.find((r) => r.id === id) ?? null;
    },
    async remove(id) {
      const at = rows.findIndex((r) => r.id === id);
      if (at >= 0) rows.splice(at, 1);
    },
  };
}
