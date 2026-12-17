import { SITE } from "../lib/site";
import {
  flattenUserText,
  formatJst,
  renderEmail,
  subjectPrefix,
  type EmailContent,
  type EmailLocale,
} from "./layout";

export type PasskeyAlertAction = "added" | "removed";

/**
 * Security alert sent when a passkey is added to or removed from an account, so a
 * stolen session quietly changing passkeys gets noticed. It carries no link: the
 * owner should go to the site themselves.
 */
export function buildPasskeyAlertEmail(opts: {
  to: string;
  locale: EmailLocale;
  action: PasskeyAlertAction;
  label: string | null;
  at: Date;
}): EmailContent {
  const { to, locale, action, at } = opts;
  const label = flattenUserText(opts.label);
  const when = `${formatJst(at, locale)} (JST)`;
  const added = action === "added";

  if (locale === "ja") {
    const heading = added ? "パスキーが追加されました" : "パスキーが削除されました";
    return renderEmail(to, `${subjectPrefix(locale)}${heading}`, {
      locale,
      preheader: added
        ? "アカウントに新しいパスキーが追加されました。"
        : "アカウントからパスキーが削除されました。",
      heading,
      intro: [
        added
          ? "ご利用のアカウントに新しいパスキー（顔・指紋認証など）が追加されました。"
          : "ご利用のアカウントからパスキーが削除されました。",
      ],
      details: [...(label ? [{ label: "パスキー名", value: label }] : []), { label: "日時", value: when }],
      footnotes: [
        "ご自身の操作であれば、対応は不要です。",
        "心当たりがない場合は、速やかにログインし、アカウント設定の「ログイン方法」を確認のうえ、見覚えのないものを削除してください。",
      ],
    });
  }

  const heading = added ? "Passkey added to your account" : "Passkey removed from your account";
  return renderEmail(to, `${subjectPrefix(locale)}${heading}`, {
    locale,
    preheader: added
      ? "A new passkey can now be used to log in to your account."
      : "A passkey can no longer be used to log in to your account.",
    heading,
    intro: [
      added
        ? "A new passkey was added to your account."
        : "A passkey was removed from your account.",
    ],
    details: [...(label ? [{ label: "Passkey", value: label }] : []), { label: "Date & time", value: when }],
    footnotes: [
      "If this was you, no action is needed.",
      `If you didn't make this change, log in to ${SITE.name.en} right away, review "Login methods" in Account Settings, and remove any you don't recognize.`,
    ],
  });
}
