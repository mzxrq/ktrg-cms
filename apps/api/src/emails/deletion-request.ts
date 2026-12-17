import { SITE } from "../lib/site";
import { formatJst, renderEmail, subjectPrefix, type EmailContent, type EmailLocale } from "./layout";

/**
 * Sent when the account owner asks for their account to be deleted (DELETE /me), so a
 * request made from a stolen or forgotten session gets noticed while it can still be
 * cancelled. No link: the owner should go to the site themselves.
 */
export function buildDeletionRequestEmail(opts: { to: string; locale: EmailLocale; at: Date; deleteOn: Date }): EmailContent {
  const { to, locale, at, deleteOn } = opts;
  const when = `${formatJst(at, locale)} (JST)`;
  const due = `${formatJst(deleteOn, locale)} (JST)`;

  if (locale === "ja") {
    const heading = "アカウントの削除申請を受け付けました";
    return renderEmail(to, `${subjectPrefix(locale)}${heading}`, {
      locale,
      preheader: "アカウントおよび獲得したスタンプなどの記録が削除されます。",
      heading,
      intro: [
        "ご利用のアカウントの削除申請を受け付けました。3日後に、アカウントおよび獲得したスタンプなどの記録がすべて削除されます。それまでであれば取り消せます。",
      ],
      details: [
        { label: "日時", value: when },
        { label: "削除予定日時", value: due },
      ],
      footnotes: [
        `削除予定日時までは取り消せます。${SITE.name.ja}にログインし、アカウント設定から削除を取り消してください。`,
        `心当たりがない場合は、速やかに${SITE.name.ja}にログインして削除を取り消し、アカウント設定の「ログイン方法」を確認してください。`,
      ],
    });
  }

  const heading = "Account deletion request received";
  return renderEmail(to, `${subjectPrefix(locale)}${heading}`, {
    locale,
    preheader: "Your account and all records, including collected stamps, will be deleted.",
    heading,
    intro: [
      "We received a request to delete your account. Your account and all records, including collected stamps, will be permanently deleted in 3 days. You can cancel anytime before then.",
    ],
    details: [
      { label: "Date & time", value: when },
      { label: "Scheduled deletion", value: due },
    ],
    footnotes: [
      `You can cancel before the deletion date by logging in to ${SITE.name.en} and opening Account Settings.`,
      `If you didn't request this, log in to ${SITE.name.en} right away, cancel the deletion, and review "Login methods" in Account Settings.`,
    ],
  });
}
