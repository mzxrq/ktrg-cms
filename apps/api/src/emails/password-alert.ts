import { formatJst, renderEmail, subjectPrefix, type EmailContent, type EmailLocale } from "./layout";

export type PasswordAlertAction = "set" | "changed" | "removed";

/** Sent whenever the password changes. Set or changed: it carries the link that undoes it, for when it was not the owner. */
export function buildPasswordAlertEmail(opts: { to: string; locale: EmailLocale; action: PasswordAlertAction; at: Date; undoUrl?: string }): EmailContent {
  const { to, locale, action, at, undoUrl } = opts;
  const when = `${formatJst(at, locale)} (JST)`;

  if (locale === "ja") {
    const heading = {
      set: "パスワードが設定されました",
      changed: "パスワードが変更されました",
      removed: "パスワードが削除されました",
    }[action];
    const summary = {
      set: "ご利用のアカウントにパスワードが設定されました。",
      changed: "ご利用のアカウントのパスワードが変更されました。",
      removed: "ご利用のアカウントからパスワードが削除されました。",
    }[action];
    return renderEmail(to, `${subjectPrefix(locale)}${heading}`, {
      locale,
      preheader: summary,
      heading,
      intro: [summary],
      details: [{ label: "日時", value: when }],
      link: undoUrl ? { label: "自分の操作ではありません", href: undoUrl } : undefined,
      footnotes: [
        "ご自身の操作であれば、対応は不要です。",
        undoUrl
          ? "心当たりがない場合は、上のボタンを押してください。パスワードを削除し、すべての端末からログアウトします。このリンクは7日間有効です。"
          : "心当たりがない場合は、メールの認証コードでログインし、プロフィールの「ログインの方法」を確認してください。",
      ],
    });
  }

  const heading = {
    set: "Password set on your account",
    changed: "Password changed",
    removed: "Password removed from your account",
  }[action];
  const summary = {
    set: "A password was set on your account.",
    changed: "Your account password was changed.",
    removed: "The password was removed from your account.",
  }[action];
  return renderEmail(to, `${subjectPrefix(locale)}${heading}`, {
    locale,
    preheader: summary,
    heading,
    intro: [summary],
    details: [{ label: "Date & time", value: when }],
    link: undoUrl ? { label: "This wasn't me", href: undoUrl } : undefined,
    footnotes: [
      "If this was you, no action is needed.",
      undoUrl
        ? "If you didn't make this change, click the button above to remove the password and log out of all devices. This link is valid for 7 days."
        : "If you didn't make this change, log in with an email verification code and review “Ways to log in” on your Profile page.",
    ],
  });
}
