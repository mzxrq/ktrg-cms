import type { Label } from "../admin-lists/list-types";
import { AUDIT_ACTIONS, type AuditAction } from "./audit-log";

// What each audit action reads as in the change log ("コースを変更", "Course changed"), so an admin reads a sentence, not
// "route.update". Most are a kind of item and a verb; the sign-in and account actions are written out whole.

const ITEM: Record<string, Label> = {
  route: { ja: "コース", en: "Course", th: "เส้นทาง" },
  spot: { ja: "経由地", en: "Waypoint", th: "จุดแวะพัก" },
  rally: { ja: "ラリー", en: "Rally", th: "แรลลี่" },
  notice: { ja: "お知らせ", en: "Notice", th: "ประกาศ" },
  post: { ja: "記事・ページ", en: "Post or page", th: "บทความ/หน้าเว็บ" },
  banner: { ja: "バナー", en: "Banner", th: "แบนเนอร์" },
  furigana: { ja: "ふりがな", en: "Furigana", th: "ฟูริงานะ" },
  place: { ja: "店舗・施設", en: "Facility", th: "สถานที่" },
  author: { ja: "投稿者", en: "Author", th: "ผู้เขียน" },
  tag: { ja: "タグ", en: "Tag", th: "แท็ก" },
  comment: { ja: "コメント", en: "Comment", th: "ความคิดเห็น" },
  site_page: { ja: "ページ", en: "Page", th: "หน้าเว็บ" },
  site_setting: { ja: "サイト設定", en: "Site setting", th: "การตั้งค่าเว็บไซต์" },
  stamp: { ja: "スタンプ", en: "Stamp", th: "แสตมป์" },
  passkey: { ja: "パスキー", en: "Passkey", th: "พาสคีย์" },
  upload: { ja: "写真", en: "Photo", th: "รูปภาพ" },
  user: { ja: "アカウント", en: "Account", th: "บัญชี" },
};

const VERB: Record<string, Label> = {
  create: { ja: "を作成", en: "created", th: "สร้าง" },
  update: { ja: "を変更", en: "updated", th: "แก้ไข" },
  delete: { ja: "を削除", en: "deleted", th: "ลบ" },
  reorder: { ja: "を並べ替え", en: "reordered", th: "จัดลำดับ" },
  publish: { ja: "を公開", en: "published", th: "เผยแพร่" },
  unpublish: { ja: "を非公開にした", en: "unpublished", th: "ยกเลิกการเผยแพร่" },
  share: { ja: "を他のコースと共有", en: "shared with another course", th: "แชร์ไปยังเส้นทางอื่นสำหรับ" },
  unshare: { ja: "のコース共有を解除", en: "unshared from another course", th: "ยกเลิกการแชร์ข้ามเส้นทางของ" },
  add: { ja: "を追加", en: "added", th: "เพิ่ม" },
  remove: { ja: "を削除", en: "removed", th: "นำออก" },
  rename: { ja: "の名前を変更", en: "renamed", th: "เปลี่ยนชื่อ" },
  approve: { ja: "を承認", en: "approved", th: "อนุมัติ" },
  refresh: { ja: "を辞書で再抽出した", en: "re-extracted from dictionary", th: "สกัดคำอ่านใหม่จากพจนานุกรมสำหรับ" },
  revoke: { ja: "を取り消した", en: "revoked", th: "เพิกถอน" },
  restore: { ja: "を復元した", en: "restored", th: "กู้คืน" },
};

const WHOLE: Partial<Record<AuditAction, Label>> = {
  "user.role.bootstrap_admin": { ja: "初期管理者に登録", en: "Registered as initial admin", th: "ลงทะเบียนเป็นผู้ดูแลระบบคนแรก" },
  "session.login": { ja: "ログイン", en: "Logged in", th: "เข้าสู่ระบบ" },
  "session.logout": { ja: "ログアウト", en: "Logged out", th: "ออกจากระบบ" },
  "session.reauth": { ja: "本人確認を実施", en: "Re-verified identity", th: "ยืนยันตัวตนซ้ำ" },
  "session.keep_staff_check": { ja: "端末のログイン維持を設定", en: "Trusted device for 30 days", th: "จดจำอุปกรณ์นี้ไว้ 30 วัน" },
  "email.add": { ja: "メールアドレスを追加", en: "Email added", th: "เพิ่มที่อยู่อีเมล" },
  "password.set": { ja: "パスワードを設定", en: "Password set", th: "ตั้งรหัสผ่าน" },
  "password.remove": { ja: "パスワードを削除", en: "Password removed", th: "ลบรหัสผ่าน" },
  "sso.link": { ja: "外部アカウント連携を追加", en: "External login connected (Google, LINE, or Apple)", th: "เชื่อมต่อบัญชีภายนอก (Google, LINE หรือ Apple)" },
  "sso.unlink": { ja: "外部アカウント連携を解除", en: "External login disconnected (Google, LINE, or Apple)", th: "ยกเลิกการเชื่อมต่อบัญชีภายนอก (Google, LINE หรือ Apple)" },
  "password.undo": { ja: "パスワードの変更を取り消した", en: "Undid password change", th: "ยกเลิกการเปลี่ยนรหัสผ่าน" },
  "user.deletion_request": { ja: "アカウントの削除を申請", en: "Requested account deletion", th: "ส่งคำขอลบบัญชี" },
  "user.deletion_cancel": { ja: "アカウントの削除申請を取り消し", en: "Canceled account deletion", th: "ยกเลิกคำขอลบบัญชี" },
  "user.deleted": { ja: "アカウントが削除された", en: "Account deleted", th: "ลบบัญชีแล้ว" },
  "spot.status.change": { ja: "経由地の状態を変更", en: "Waypoint status changed", th: "เปลี่ยนสถานะจุดแวะพัก" },
  "spot.reorder": { ja: "経由地を並べ替え", en: "Waypoints reordered", th: "จัดลำดับจุดแวะพัก" },
  "rally.members.update": { ja: "ラリーの構成内容を変更", en: "Updated rally contents", th: "แก้ไขเนื้อหาในแรลลี่" },
  "rally.kind.change": { ja: "ラリーの構成方法を変更", en: "Changed rally structure", th: "เปลี่ยนรูปแบบโครงสร้างแรลลี่" },
  "user.role.change": { ja: "権限を変更", en: "Role changed", th: "เปลี่ยนสิทธิ์การใช้งาน" },
  "site.backup": { ja: "サイトデータをエクスポート", en: "Exported site content", th: "ส่งออกข้อมูลเว็บไซต์" },
  "user.restrict": { ja: "アカウントを制限", en: "Account restricted", th: "จำกัดสิทธิ์บัญชี" },
  "user.restriction_lift": { ja: "アカウントの制限を解除", en: "Account restriction lifted", th: "ยกเลิกการจำกัดสิทธิ์บัญชี" },
  "user.deletion_request_by_admin": { ja: "アカウントの削除を予約（管理者）", en: "Scheduled account deletion (admin)", th: "กำหนดเวลาลบบัญชี (โดยผู้ดูแลระบบ)" },
  "user.deletion_cancel_by_admin": { ja: "アカウントの削除予約を取り消し（管理者）", en: "Canceled scheduled deletion (admin)", th: "ยกเลิกกำหนดเวลาลบบัญชี (โดยผู้ดูแลระบบ)" },
  "user.deletion_appeal": { ja: "アカウント削除への異議を送信", en: "Submitted deletion appeal", th: "ยื่นคำคัดค้านการลบบัญชี" },
  "user.deleted_by_admin": { ja: "アカウントを即時削除（管理者）", en: "Immediately deleted account (admin)", th: "ลบบัญชีทันที (โดยผู้ดูแลระบบ)" },
  "upload.create": { ja: "写真をアップロード", en: "Photo uploaded", th: "อัปโหลดรูปภาพ" },
};

/** The words for one action; an action without words of its own (a new one) falls back to its code. */
export function auditActionLabel(action: AuditAction): Label {
  const whole = WHOLE[action];
  if (whole) return whole;
  const verb = VERB[action.split(".").at(-1)!];
  const item = ITEM[AUDIT_ACTIONS[action]];
  if (!verb || !item) return { ja: action, en: action };
  return { ja: `${item.ja}${verb.ja}`, en: `${item.en} ${verb.en}`, ...(verb.th && item.th ? { th: `${verb.th}${item.th}` } : {}) };
}

/** Every action as a choice of the change log's "what" field. */
export const AUDIT_ACTION_OPTIONS = (Object.keys(AUDIT_ACTIONS) as AuditAction[]).map((value) => ({ value, label: auditActionLabel(value) }));
