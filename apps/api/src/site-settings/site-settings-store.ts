import { eq, sql } from "drizzle-orm";
import { writeAudit } from "../audit/audit-store";
import type { Db } from "../db/client";
import { siteSettings } from "../db/schema";
import { SETTING_AUDIT, SETTING_TARGET, type SiteSettingsStore } from "./site-settings";

export function createDrizzleSiteSettingsStore(db: Db): SiteSettingsStore {
  return {
    async get(key) {
      const [row] = await db.select({ value: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, key)).limit(1);
      return row?.value ?? null;
    },
    async set(actor, key, value, expected) {
      return db.transaction(async (tx) => {
        let saved: { at: Date } | undefined;
        if (expected === null) {
          // The first save of this setting: there is no row to lock, so of two first saves only the one that inserts wins.
          [saved] = await tx.insert(siteSettings).values({ key, value }).onConflictDoNothing().returning({ at: siteSettings.updatedAt });
        } else {
          if (expected !== undefined) {
            // Locked until this save ends, so two saves over the same version cannot both pass.
            const [row] = await tx.select({ at: siteSettings.updatedAt }).from(siteSettings).where(eq(siteSettings.key, key)).for("update");
            if (row?.at.toISOString() !== expected) return null;
          }
          [saved] = await tx
            .insert(siteSettings)
            .values({ key, value })
            .onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedAt: sql`clock_timestamp()` } })
            .returning({ at: siteSettings.updatedAt });
        }
        if (!saved) return null;
        await writeAudit(tx, { actorUserId: actor, action: SETTING_AUDIT, targetId: SETTING_TARGET[key] ?? null });
        // The version of this save, read inside it: a version read afterwards could already be someone else's.
        return saved.at.toISOString();
      });
    },
    async version(key) {
      const [row] = await db.select({ at: siteSettings.updatedAt }).from(siteSettings).where(eq(siteSettings.key, key)).limit(1);
      return row ? row.at.toISOString() : null;
    },
  };
}
