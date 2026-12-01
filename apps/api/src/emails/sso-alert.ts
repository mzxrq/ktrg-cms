import { SITE } from "../lib/site";
import type { SsoProvider } from "../auth/sso";
import { formatJst, renderEmail, subjectPrefix, type EmailContent, type EmailLocale } from "./layout";

export type SsoAlertAction = "connected" | "disconnected";

const PROVIDER_NAMES: Record<SsoProvider, string> = { google: "Google", line: "LINE", apple: "Apple" };

/**
 * Security alert sent when a Google, LINE or Apple account is connected to or disconnected from an account (a new way in,
 * or one taken away), like the passkey alert. No link: the owner should go to the site themselves. Wording by the user
 * (2026-11-30); the footnotes are the passkey alert's.
 */
export function buildSsoAlertEmail(opts: { to: string; locale: EmailLocale; action: SsoAlertAction; provider: SsoProvider; at: Date }): EmailContent {
  const { to, locale, action, at } = opts;
  const provider = PROVIDER_NAMES[opts.provider];
  const when = `${formatJst(at, locale)} (JST)`;
  const connected = action === "connected";

  if (locale === "ja") {
    const heading = connected ? `${provider}アカウントが連携されました` : `${provider}アカウントの連携が解除されました`;
    const body = connected ? `ご利用のアカウントに${provider}アカウントが連携されました。` : `ご利用のアカウントから${provider}アカウントの連携が解除されました。`;
    return renderEmail(to, `${subjectPrefix(locale)}${heading}`, {
      locale,
      preheader: body,
      heading,
      intro: [body],
      details: [{ label: "日時", value: when }],
      footnotes: [
        "ご自身の操作であれば、対応は不要です。",
        "心当たりがない場合は、速やかにログインし、プロフィールの「ログインの方法」を確認のうえ、見覚えのないものを削除してください。",
      ],
    });
  }

  const heading = connected ? `${provider} connected to your account` : `${provider} disconnected from your account`;
  const body = connected ? `${provider} was connected to your account.` : `${provider} was disconnected from your account.`;
  return renderEmail(to, `${subjectPrefix(locale)}${heading}`, {
    locale,
    preheader: body,
    heading,
    intro: [body],
    details: [{ label: "Date & time", value: when }],
    footnotes: [
      "If this was you, no action is needed.",
      `If you didn't make this change, log in to ${SITE.name.en} right away, review “Ways to log in” on your Profile page, and remove any you don't recognize.`,
    ],
  });
}
