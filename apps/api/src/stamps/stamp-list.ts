import { and, eq } from "drizzle-orm";
import { t } from "elysia";
import type { ReadDef } from "../admin-lists/list-routes";
import type { ListReader } from "../admin-lists/list-service";
import { afterCursor, newestFirst } from "../admin-lists/list-sql";
import type { ListReadStore } from "../admin-lists/list-types";
import type { KitServices } from "../auth/route-kit";
import type { Db } from "../db/client";
import { spotTranslations, stamps, users } from "../db/schema";
import type { StampListRow } from "./stamp-types";

/** What an admin may change on a stamp: only whether it is revoked. */
export const STAMP_FIELDS = { revoked: t.Boolean() };

const columns = {
  id: stamps.id,
  createdAt: stamps.createdAt,
  memberId: users.publicId,
  spotName: spotTranslations.name,
  flagged: stamps.flagged,
  flagReason: stamps.flagReason,
  revokedAt: stamps.revokedAt,
};

export function createDrizzleStampListStore(db: Db): ListReadStore<StampListRow> {
  const out = (r: { id: string; createdAt: Date; memberId: string; spotName: string | null; flagged: boolean; flagReason: string | null; revokedAt: Date | null }): StampListRow => ({
    id: r.id,
    createdAt: r.createdAt,
    updatedAt: r.createdAt,
    memberId: r.memberId,
    spotName: r.spotName ?? "",
    flagged: r.flagged,
    flagReason: r.flagReason,
    revoked: r.revokedAt !== null,
  });
  const base = () =>
    db
      .select(columns)
      .from(stamps)
      .innerJoin(users, eq(users.id, stamps.userId))
      .leftJoin(spotTranslations, and(eq(spotTranslations.spotId, stamps.spotId), eq(spotTranslations.locale, "ja")));
  return {
    async list(cursor, limit) {
      return (await base().where(afterCursor(stamps.createdAt, stamps.id, cursor)).orderBy(...newestFirst(stamps.createdAt, stamps.id)).limit(limit)).map(out);
    },
    async get(id) {
      const [row] = await base().where(eq(stamps.id, id)).limit(1);
      return row ? out(row) : null;
    },
  };
}

export interface StampListServices extends KitServices {
  stampList: ListReader<StampListRow>;
}

const yesNo = { yes: { ja: "はい", en: "Yes", th: "ใช่" }, no: { ja: "いいえ", en: "No", th: "ไม่ใช่" } };

/**
 * The stamps as an admin list (`stamp.review`), newest first. Stamps appear on their own when visitors collect them;
 * the form shows one and has one switch, 取り消す (revoked). Saving goes to stamp-admin-routes.ts, not the generic writes.
 */
export const stampList: ReadDef<"stamps", StampListRow, StampListServices> & { fields: typeof STAMP_FIELDS } = {
  key: "stamps",
  permission: "stamp.review",
  service: (s) => s.stampList,
  fields: STAMP_FIELDS,
  ops: { create: false, edit: true, delete: false },
  ui: {
    title: { ja: "スタンプ", en: "Stamps", th: "แสตมป์" },
    intro: {
      ja: "利用者がスポット付近で獲得したスタンプの一覧です（自動記録されるため手動作成は不要です）。GPSの精度が低い記録には要確認フラグが付きます。不正が疑われるスタンプは取り消しでき、履歴から復元も可能です。",
      en: "Stamps collected by visitors near spots (recorded automatically). Entries with low GPS accuracy are flagged for review. Suspicious stamps can be revoked and restored later if needed.",
      th: "รายการแสตมป์ที่ผู้ใช้สะสมเมื่ออยู่ใกล้จุดแวะ (บันทึกอัตโนมัติ) รายการที่สัญญาณ GPS ความแม่นยำต่ำจะถูกทำเครื่องหมายให้ตรวจสอบ สามารถยกเลิกแสตมป์ที่น่าสงสัยและกู้คืนภายหลังได้",
    },
    titleField: "spotName",
    fields: [
      { name: "spotName", kind: "text", label: { ja: "スポット", en: "Spot", th: "จุดแวะ" }, readOnly: true, inList: {} },
      { name: "memberId", kind: "text", label: { ja: "会員番号", en: "Member ID", th: "รหัสสมาชิก" }, readOnly: true, inList: {} },
      { name: "flagged", kind: "boolean", label: { ja: "要確認", en: "Flagged", th: "ต้องตรวจสอบ" }, readOnly: true, inList: { ...yesNo, tone: { yes: "warn" } } },
      { name: "flagReason", kind: "text", label: { ja: "理由", en: "Reason", th: "เหตุผล" }, readOnly: true },
      { name: "revoked", kind: "boolean", label: { ja: "取り消し", en: "Revoked", th: "ยกเลิกแล้ว" }, inList: { ...yesNo, tone: { yes: "bad" } } },
      { name: "createdAt", kind: "datetime", label: { ja: "獲得日時", en: "Collected at", th: "วันเวลาที่ได้รับ" }, readOnly: true },
    ],
  },
};
