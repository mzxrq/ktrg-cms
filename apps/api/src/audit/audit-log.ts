import { auditLog } from "../db/schema";

/**
 * THE list of audited actions and the kind of thing each one acts on.
 *
 * - A new audited action must be added here first (it is type checked).
 * - An entry stores ids only: who did it (a user id) and what it was done to (a row id).
 *   Never an email, name, IP, label or free text: the audit log keeps rows for good,
 *   even after the account is deleted, so it must not hold personal data.
 */
export const AUDIT_ACTIONS = {
  /** ADMIN_EMAILS made this account an admin on an email-code login. */
  "user.role.bootstrap_admin": "user",
  /** An editor or admin logged in (email code or passkey). Participants are not recorded. */
  "session.login": "user",
  /** An editor or admin logged out on purpose (a session that just expires leaves no entry). */
  "session.logout": "user",
  /** A fresh-login re-check passed (needed before role changes). */
  "session.reauth": "user",
  /** An editor or admin chose to keep this device, so the admin check asks after 30 days. */
  "session.keep_staff_check": "user",
  /** A passkey-only account added its first email. */
  "email.add": "user",
  /** The optional password was set or changed, removed, or undone from the link in the email. */
  "password.set": "user",
  "password.remove": "user",
  "password.undo": "user",
  /** A Google, LINE or Apple account was linked to the account, or removed from it. */
  "sso.link": "user",
  "sso.unlink": "user",
  "passkey.add": "passkey",
  "passkey.remove": "passkey",
  "passkey.rename": "passkey",
  /** DELETE /me: the owner asked for their account to be deleted. */
  "user.deletion_request": "user",
  /** The owner cancelled a pending deletion request. */
  "user.deletion_cancel": "user",
  /** The grace period ended and the account and its data were deleted (done by the purge script, so no actor). */
  "user.deleted": "user",
  /** Admin content: routes (an order change has no single target). */
  "route.create": "route",
  "route.update": "route",
  "route.delete": "route",
  "route.reorder": "route",
  /** The course's own 公開する / 公開をやめる. */
  "route.publish": "route",
  "route.unpublish": "route",
  /** Admin content: stamp places. A reorder is recorded against the route it happened in. */
  "spot.create": "spot",
  "spot.update": "spot",
  "spot.delete": "spot",
  "spot.publish": "spot",
  "spot.unpublish": "spot",
  "spot.status.change": "spot",
  "spot.reorder": "route",
  /** A place was put on another course too, or moved there. */
  "spot.share": "spot",
  "spot.unshare": "spot",
  /** Admin rallies: made, renamed, published or not, reordered (no single target), what is in it set, deleted. */
  "rally.create": "rally",
  "rally.update": "rally",
  "rally.publish": "rally",
  "rally.unpublish": "rally",
  "rally.reorder": "rally",
  "rally.members.update": "rally",
  "rally.kind.change": "rally",
  "rally.delete": "rally",
  /** Admin trail notices (admin-lists): made, changed (including published or not), deleted. */
  "notice.create": "notice",
  "notice.update": "notice",
  "notice.delete": "notice",
  /** Admin banners (admin-lists): made, changed (including published or not), deleted. */
  /** Admin content: blog posts. */
  "post.create": "post",
  "post.update": "post",
  "post.delete": "post",
  "banner.create": "banner",
  "banner.update": "banner",
  "banner.delete": "banner",
  "banner.reorder": "banner",
  /** The furigana words (admin-lists): made, changed, deleted. */
  "furigana.create": "furigana",
  "furigana.update": "furigana",
  "furigana.delete": "furigana",
  /** A dictionary suggestion was approved (it becomes a person's word). */
  "furigana.approve": "furigana",
  /** The dictionary read the site again (the hourly job has no account). */
  "furigana.refresh": "furigana",
  /** The places directory (admin-lists): made, changed (including published or not), deleted. */
  "place.create": "place",
  "place.update": "place",
  "place.delete": "place",
  /** Blog writers (admin-lists): made, changed, deleted. */
  "author.create": "author",
  "author.update": "author",
  "author.delete": "author",
  /** Blog tags (admin-lists): made, changed, deleted. */
  "tag.create": "tag",
  "tag.update": "tag",
  "tag.delete": "tag",
  /** Blog comments (admin-lists): status changed, deleted. */
  "comment.update": "comment",
  "comment.delete": "comment",
  /** The pages editors make (admin-lists): made, changed (including published or not), deleted. */
  "site_page.create": "site_page",
  "site_page.update": "site_page",
  "site_page.delete": "site_page",
  /** A site-wide setting was changed (the target is the setting's key, never its value). */
  "site_setting.update": "site_setting",
  /** An admin downloaded the site's content (2026-12-07). */
  "site.backup": "site_setting",
  /** An admin downloaded the raw page views, changed the monthly report email, or sent themselves a test of it. */
  "report.export": "site_setting",
  "report.settings": "site_setting",
  "report.test_send": "site_setting",
  /** An admin revoked a stamp (kept as a record, hidden from progress) or took the revoke back. */
  "stamp.revoke": "stamp",
  "stamp.restore": "stamp",
  /** An admin changed another account's role (that account's sessions are ended in the same step). */
  "user.role.change": "user",
  /** An admin restricted an account (it can look but not take part), or lifted that. */
  "user.restrict": "user",
  "user.restriction_lift": "user",
  /** An admin asked for an account to be deleted after the usual 3 days, or cancelled that. */
  "user.deletion_request_by_admin": "user",
  "user.deletion_cancel_by_admin": "user",
  /** The owner answered an admin's deletion. The words stay on the account, never in the log. */
  "user.deletion_appeal": "user",
  /** An admin deleted an account at once (a test account). */
  "user.deleted_by_admin": "user",
  /** An admin uploaded a photo (the target is the file's UUID in storage). */
  "upload.create": "upload",
} as const satisfies Record<string, string>;

export type AuditAction = keyof typeof AUDIT_ACTIONS;

export interface AuditEntry {
  /** The account that did it. Null only for the system itself (no account). */
  actorUserId: string | null;
  action: AuditAction;
  /** The id of the row it was done to, or null when the action has no single target. */
  targetId: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Check an entry and turn it into an audit_log row. Throws on anything but a known action
 * and UUID ids, so an email or a name can never be written, even by mistake.
 */
export function auditRow(entry: AuditEntry): typeof auditLog.$inferInsert {
  if (!Object.hasOwn(AUDIT_ACTIONS, entry.action)) throw new Error(`audit: unknown action "${entry.action}"`);
  for (const [field, id] of [["actorUserId", entry.actorUserId], ["targetId", entry.targetId]] as const) {
    // Say which field was wrong, never echo the value: it might be the PII we are refusing.
    if (id !== null && !UUID.test(id)) throw new Error(`audit: ${field} must be a UUID (ids only, no personal data)`);
  }
  return {
    actorUserId: entry.actorUserId,
    action: entry.action,
    targetType: AUDIT_ACTIONS[entry.action],
    targetId: entry.targetId,
  };
}

/** Writes audit entries. The Drizzle version is in audit-store.ts, an in-memory one below. */
export interface AuditWriter {
  record(entry: AuditEntry): Promise<void>;
}

/** In-memory writer for tests: applies the same checks, keeps the rows. */
export function createMemoryAuditWriter() {
  const rows: (typeof auditLog.$inferInsert)[] = [];
  const writer: AuditWriter = {
    async record(entry) {
      rows.push(auditRow(entry));
    },
  };
  return { writer, rows };
}
