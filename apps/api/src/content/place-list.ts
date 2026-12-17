import { eq, inArray } from "drizzle-orm";
import type { ReadDef } from "../admin-lists/list-routes";
import type { ListReader } from "../admin-lists/list-service";
import { afterCursor, newestFirst } from "../admin-lists/list-sql";
import type { Label, ListReadStore, ListRow } from "../admin-lists/list-types";
import type { KitServices } from "../auth/route-kit";
import type { Db } from "../db/client";
import { spots, spotTranslations, type spotKinds } from "../db/schema";
import { emptyTexts, flattenTexts, SPOT_TEXT } from "../db/translations";

/** A waypoint in the all-waypoints list: enough to find it and see what still blocks publishing. */
export interface PlaceListRow extends ListRow {
  routeId: string;
  nameJa: string;
  nameEn: string | null;
  kind: (typeof spotKinds)[number];
  status: "open" | "caution" | "closed" | "info";
  published: boolean;
  /** Visitors can stamp here (the switch on a waypoint). */
  stampable: boolean;
  positionVerified: boolean;
  permissionConfirmed: boolean;
}

export function createDrizzlePlaceListStore(db: Db): ListReadStore<PlaceListRow> {
  async function withNames(rows: (typeof spots.$inferSelect)[]): Promise<PlaceListRow[]> {
    if (rows.length === 0) return [];
    const names = flattenTexts(SPOT_TEXT, await db.select().from(spotTranslations).where(inArray(spotTranslations.spotId, rows.map((r) => r.id))), (t) => t.spotId);
    return rows.map((r) => {
      const n = names.get(r.id) ?? emptyTexts(SPOT_TEXT);
      return {
        id: r.id,
        routeId: r.routeId,
        nameJa: n.nameJa ?? "",
        nameEn: n.nameEn,
        kind: r.kind,
        status: r.status,
        published: r.published,
        stampable: r.stampable,
        positionVerified: r.positionVerified,
        permissionConfirmed: r.permissionConfirmed,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      };
    });
  }
  return {
    async list(cursor, limit) {
      return withNames(
        await db.select().from(spots).where(afterCursor(spots.createdAt, spots.id, cursor)).orderBy(...newestFirst(spots.createdAt, spots.id)).limit(limit),
      );
    },
    async get(id) {
      const [row] = await db.select().from(spots).where(eq(spots.id, id)).limit(1);
      return row ? ((await withNames([row]))[0] ?? null) : null;
    },
  };
}

export interface PlaceListServices extends KitServices {
  placeList: ListReader<PlaceListRow>;
}

const KIND_LABELS: Record<PlaceListRow["kind"], Label> = {
  temple: { ja: "寺社", en: "Temple or shrine", th: "วัดและศาลเจ้า" },
  mound: { ja: "経塚", en: "Sutra mound", th: "เนินฝังพระสูตร" },
  view: { ja: "見どころ", en: "Point of interest", th: "จุดน่าสนใจ" },
  turn: { ja: "分岐", en: "Junction", th: "ทางแยก" },
  danger: { ja: "注意箇所", en: "Caution", th: "จุดควรระวัง" },
  toilet: { ja: "トイレ", en: "Toilet", th: "ห้องน้ำ" },
  rest_area: { ja: "休憩所", en: "Rest area", th: "จุดพักผ่อน" },
  drinking_water: { ja: "水場", en: "Drinking water", th: "จุดน้ำดื่ม" },
  vending_machine: { ja: "自動販売機", en: "Vending machines", th: "ตู้กดน้ำอัตโนมัติ" },
  bus_stop: { ja: "バス停", en: "Bus stop", th: "ป้ายรถเมล์" },
  station: { ja: "駅", en: "Station", th: "สถานีรถไฟ" },
  parking: { ja: "駐車場", en: "Parking", th: "ที่จอดรถ" },
  ferry: { ja: "港・フェリー乗り場", en: "Port or ferry", th: "ท่าเรือ / ท่าเรือเฟอร์รี่" },
  campsite: { ja: "キャンプ場", en: "Campsite", th: "ลานกางเต็นท์" },
  other: { ja: "その他", en: "Other", th: "อื่นๆ" },
};

/**
 * Every waypoint on every route in one list (`spot.manage`), newest first. Read only: a waypoint is edited in its
 * route's map editor, so a row opens there. The ticks show what still keeps it from being published.
 */
export const placeList: ReadDef<"places", PlaceListRow, PlaceListServices> = {
  key: "places",
  permission: "spot.manage",
  service: (s) => s.placeList,
  ops: { create: false, edit: false, delete: true },
  ui: {
    title: { ja: "経由地一覧", en: "All waypoints", th: "จุดแวะพักทั้งหมด" },
    intro: {
      ja: "すべてのコースの経由地一覧です。名称を選択すると編集できます。公開するには位置の確認（スタンプ対象の経由地は現地の許可確認も）が必要です。",
      en: "All waypoints across every course. Select a name to edit it. Publishing requires verified coordinates (plus on-site permission for stampable waypoints).",
      th: "รายการจุดแวะพักทั้งหมดจากทุกเส้นทาง เลือกชื่อเพื่อแก้ไข ก่อนเผยแพร่ต้องยืนยันพิกัดตำแหน่ง (และยืนยันการขออนุญาตสถานที่จริงสำหรับจุดที่สะสมแสตมป์ได้)",
    },
    deleteWarning: { ja: "この経由地を削除します。コースおよび地図上から削除され、他のコースと共有されている場合はそちらからも削除されます。元に戻せません。よろしいですか？", en: "Delete this waypoint? It will be removed from its course, map, and any other courses sharing it. This cannot be undone.", th: "ต้องการลบจุดแวะพักนี้หรือไม่? จุดนี้จะถูกลบออกจากเส้นทาง แผนที่ และเส้นทางอื่นที่ใช้ร่วมกัน ไม่สามารถกู้คืนได้" },
    titleField: "name",
    linkTo: "places/{id}",
    fields: [
      { name: "name", kind: "bilingual", label: { ja: "名称", en: "Name", th: "ชื่อ" }, readOnly: true },
      { name: "routeId", kind: "route", label: { ja: "コース", en: "Course", th: "เส้นทาง" }, readOnly: true, inList: {} },
      {
        name: "kind",
        kind: "select",
        label: { ja: "種類", en: "Type", th: "ประเภท" },
        readOnly: true,
        options: Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label })),
        inList: {},
      },
      { name: "published", kind: "boolean", label: { ja: "公開", en: "Published", th: "การเผยแพร่" }, readOnly: true, inList: { yes: { ja: "公開中", en: "Published", th: "เผยแพร่แล้ว" }, no: { ja: "下書き", en: "Draft", th: "ฉบับร่าง" } } },
      {
        name: "positionVerified",
        kind: "boolean",
        label: { ja: "位置を確認済み", en: "Location verified", th: "ยืนยันตำแหน่งแล้ว" },
        readOnly: true,
        inList: { yes: { ja: "位置を確認済み", en: "Location verified", th: "ยืนยันตำแหน่งแล้ว" }, no: { ja: "位置未確認", en: "Location unverified", th: "ยังไม่ได้ยืนยันตำแหน่ง" }, tone: { no: "warn" } },
      },
      {
        name: "stampable",
        kind: "boolean",
        label: { ja: "スタンプ対象", en: "Stampable", th: "สะสมแสตมป์ได้" },
        readOnly: true,
        inList: { yes: { ja: "スタンプ対象", en: "Stampable", th: "สะสมแสตมป์ได้" } },
      },
      {
        name: "permissionConfirmed",
        kind: "boolean",
        label: { ja: "許可確認済み", en: "Permission confirmed", th: "ยืนยันการอนุญาตแล้ว" },
        readOnly: true,
        inList: { yes: { ja: "許可確認済み", en: "Permission confirmed" } },
      },
      {
        name: "status",
        kind: "select",
        label: { ja: "状態", en: "Status", th: "สถานะ" },
        readOnly: true,
        options: [
          { value: "open", label: { ja: "通常", en: "Normal", th: "ปกติ" } },
          { value: "caution", label: { ja: "注意", en: "Caution", th: "โปรดระวัง" } },
          { value: "closed", label: { ja: "通行止め", en: "Closed", th: "ปิดเส้นทาง" } },
          { value: "info", label: { ja: "案内のみ", en: "Info only", th: "ให้ข้อมูลเท่านั้น" } },
        ],
        inList: {},
      },
    ],
  },
};
