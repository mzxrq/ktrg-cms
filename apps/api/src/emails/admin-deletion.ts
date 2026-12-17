import { formatJst, renderEmail, subjectPrefix, type EmailContent, type EmailLocale } from "./layout";

/**
 * Sent when an admin asks for an account to be deleted, a week ahead, so its owner can appeal. No link, as in every account
 * email: the owner goes to the site themselves, and the appeal is written on their profile page.
 */
export function buildAdminDeletionEmail(opts: { to: string; locale: EmailLocale; at: Date; deleteOn: Date }): EmailContent {
  const { to, locale, at, deleteOn } = opts;
  const when = `${formatJst(at, locale)} (JST)`;
  const due = `${formatJst(deleteOn, locale)} (JST)`;

  if (locale === "ja") {
    const heading = "管理者によりアカウントの削除が予定されています";
    return renderEmail(to, `${subjectPrefix(locale)}${heading}`, {
      locale,
      preheader: "7日後に、アカウントおよび獲得したスタンプなどの記録が削除されます。",
      heading,
      intro: [
        "管理者により、ご利用のアカウントの削除が予定されています。7日後に、アカウントおよび獲得したスタンプなどの記録が削除されます。",
        "異議がある場合は、期限までにログインし、アカウント設定から理由を送信してください。管理者が確認します。",
      ],
      details: [
        { label: "日時", value: when },
        { label: "削除予定日時", value: due },
      ],
      footnotes: ["期限までに異議の送信がない場合、予定日時をもって削除が実行されます。"],
    });
  }

  const heading = "An administrator has scheduled your account for deletion";
  return renderEmail(to, `${subjectPrefix(locale)}${heading}`, {
    locale,
    preheader: "Your account and all records, including collected stamps, will be deleted in 7 days.",
    heading,
    intro: [
      "An administrator has scheduled your account for deletion. Your account and all records, including collected stamps, will be deleted in 7 days.",
      "If you wish to appeal, log in before the deletion date and submit your reason from Account Settings for an administrator to review.",
    ],
    details: [
      { label: "Date & time", value: when },
      { label: "Scheduled deletion", value: due },
    ],
    footnotes: ["If no appeal is submitted by the deadline, the deletion will proceed as scheduled."],
  });
}
