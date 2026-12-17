import { publicCache } from "../lib/public-cache";
import { Elysia } from "elysia";
import type { ListDef } from "../admin-lists/list-routes";
import type { KitServices } from "../auth/route-kit";
import type { NoticeService } from "./notice-service";
import { NOTICE_FIELDS, type NoticeLink, type NoticeRow } from "./notice-types";

export interface NoticeServices extends KitServices {
  notices: NoticeService;
}

/**
 * The admin list of trail notices: `/admin/lists/notices`, admins only (`notice.manage`). Its screens are drawn from
 * `ui` (CLAUDE.md, "Spot status and safety": entered by hand after checking an official source).
 */
export const noticeList: ListDef<"notices", typeof NOTICE_FIELDS, NoticeRow, NoticeServices> = {
  key: "notices",
  permission: "notice.manage",
  fields: NOTICE_FIELDS,
  service: (s) => s.notices,
  ops: { create: true, edit: true, delete: true },
  ui: {
    history: true,
    title: { ja: "お知らせ", en: "Notices", th: "ประกาศ" },
    intro: {
      ja: "通行止めや注意箇所などのお知らせを管理します。自治体や寺社の公式サイトなどで一次情報を確認のうえ作成し、確認日と出典を入力してください。タイトルを選択すると編集できます。",
      en: "Trail closures, hazards, and operational notices. Verify official sources (prefecture, municipality, temple, or shrine websites) before posting, and record the verification date and source. Select a title to edit.",
      th: "ประกาศเกี่ยวกับการปิดเส้นทางหรือจุดเสี่ยงอันตราย กรุณาตรวจสอบข้อมูลทางการ (จังหวัด เทศบาล วัด หรือศาลเจ้า) ก่อนเขียน พร้อมระบุวันที่ตรวจสอบและแหล่งที่มา เลือกชื่อเรื่องเพื่อแก้ไข",
    },
    newLabel: { ja: "新しいお知らせ", en: "New notice", th: "ประกาศใหม่" },
    deleteWarning: { ja: "このお知らせを削除します。よろしいですか？", en: "Delete this notice?", th: "ต้องการลบประกาศนี้หรือไม่?" },
    titleField: "title",
    fields: [
      { name: "title", kind: "bilingual", label: { ja: "タイトル", en: "Title", th: "หัวข้อประกาศ" }, required: true },
      { name: "body", kind: "bilingual-long", label: { ja: "本文", en: "Body", th: "เนื้อหา" }, required: true },
      {
        name: "routeId",
        kind: "route",
        label: { ja: "対象コース", en: "Course", th: "เส้นทาง" },
        noneLabel: { ja: "全体（コース指定なし）", en: "All courses (general notice)", th: "ทั้งหมด (ไม่ระบุเส้นทาง)" },
        inList: { empty: { ja: "全体", en: "All courses", th: "ทั้งหมด" } },
      },
      {
        name: "sourceUrl",
        kind: "url",
        label: { ja: "出典URL", en: "Source URL", th: "URL แหล่งที่มา" },
        hint: { ja: "https:// で始まる公式ページのURL", en: "Official page URL starting with https://", th: "URL หน้าเว็บทางการที่ขึ้นต้นด้วย https://" },
        required: true,
      },
      {
        name: "sourceName",
        kind: "bilingual",
        label: { ja: "出典名", en: "Source name", th: "ชื่อแหล่งที่มา" },
        hint: { ja: "例：奈良県 / 御所市", en: "e.g., Nara Prefecture / Gose City", th: "เช่น จังหวัดนารา / เมืองโกเสะ" },
        required: true,
      },
      {
        name: "verifiedOn",
        kind: "date",
        label: { ja: "確認日", en: "Verified on", th: "วันที่ตรวจสอบ" },
        hint: { ja: "出典情報を最終確認した日付です（利用者画面にも表示されます）。", en: "Date the official source was last verified (displayed to visitors).", th: "วันที่ตรวจสอบแหล่งข้อมูลล่าสุด (แสดงให้ผู้เข้าชมเห็น)" },
        required: true,
        inList: { text: { ja: "確認日：{value}", en: "Verified {value}", th: "ตรวจสอบเมื่อ {value}" } },
      },
      {
        name: "expiresOn",
        kind: "date",
        label: { ja: "掲載終了日", en: "Display until", th: "แสดงถึงวันที่" },
        hint: { ja: "この日を過ぎると自動的に非表示になります。空欄の場合は手動で非公開または削除するまで表示されます。", en: "Automatically hidden after this date. Leave blank to keep visible until unpublished or deleted.", th: "ซ่อนอัตโนมัติหลังพ้นวันนี้ เว้นว่างไว้หากต้องการให้แสดงจนกว่าจะลบหรือยกเลิกการเผยแพร่" },
        optional: true,
        inList: { text: { ja: "{value} まで", en: "Until {value}", th: "ถึง {value}" }, empty: { ja: "期限なし", en: "No end date", th: "ไม่มีกำหนดสิ้นสุด" } },
      },
      {
        name: "closure",
        kind: "boolean",
        label: { ja: "通行止め・閉鎖のお知らせ（赤枠で一覧の先頭に表示）", en: "Closure alert (highlighted in red and pinned to top)", th: "ประกาศปิดเส้นทาง (เน้นสีแดงและปักหมุดไว้บนสุด)" },
        inList: { yes: { ja: "通行止め", en: "Closed", th: "ปิดเส้นทาง" } },
      },
      {
        name: "postId",
        kind: "relation",
        to: "posts",
        label: { ja: "詳細記事・関連ページ", en: "Detailed post or page", th: "บทความหรือหน้าเว็บดูรายละเอียด" },
        hint: {
          ja: "このお知らせの詳細を記載したブログ記事や固定ページがある場合に選択します（公開中のページのみ利用者にリンク表示されます）。",
          en: "Link to a blog post or page with further details (shown to visitors only while that post or page is published).",
          th: "เลือกบทความบล็อกหรือหน้าเว็บที่มีรายละเอียดเพิ่มเติม (ผู้เข้าชมจะเห็นลิงก์เฉพาะเมื่อหน้านั้นเผยแพร่อยู่)",
        },
        noneLabel: { ja: "（なし）", en: "(none)", th: "(ไม่มี)" },
      },
      {
        name: "published",
        kind: "boolean",
        label: { ja: "公開する（利用者に表示）", en: "Publish (visible to visitors)", th: "เผยแพร่ (แสดงต่อผู้เข้าชม)" },
        inList: { yes: { ja: "公開中", en: "Published", th: "เผยแพร่แล้ว" }, no: { ja: "下書き", en: "Draft", th: "ฉบับร่าง" } },
      },
    ],
  },
};

/**
 * What a visitor sees of a notice: no draft flag, no edit times, no other languages (the site speaks ja / en), and the
 * linked post only as `post` (null while it is a draft), never its bare id.
 */
const publicOut = ({ published: _p, createdAt: _c, updatedAt: _u, translations: _t, postId: _l, ...n }: NoticeRow & { post: NoticeLink | null }) => n;

/** What visitors read, no login: published notices that have not expired (Japan time), closures first, then the most recently checked. */
export function publicNoticeRoutes(getNotices: () => NoticeService) {
  return new Elysia({ detail: { tags: ["Content"] } }).get("/notices", async ({ set }) => {
    publicCache(set, 30); // hazards and closures: a shorter wait than the rest
    return { ok: true as const, notices: (await getNotices().publicNotices()).map(publicOut) };
  });
}
