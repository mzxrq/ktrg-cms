import { renderEmail, subjectPrefix, type EmailContent, type EmailLocale } from "./layout";

/**
 * Fresh-login code: the account is already logged in and is about to do something that
 * needs a recent proof it is really them (such as changing someone's role). No link.
 */
export function buildReauthEmail(opts: {
  to: string;
  locale: EmailLocale;
  code: string;
  ttlMinutes: number;
}): EmailContent {
  const { to, locale, code, ttlMinutes } = opts;

  if (locale === "ja") {
    return renderEmail(to, `${subjectPrefix(locale)}本人確認の番号`, {
      locale,
      preheader: `ご本人確認の認証コードは ${code} です（${ttlMinutes}分間有効）`,
      heading: "ご本人確認の認証コード",
      intro: [
        "重要な操作を続けるため、ご本人確認を行います。",
        "次の認証コードを入力してください。",
      ],
      highlight: code,
      footnotes: [
        `このコードは${ttlMinutes}分間有効で、1回のみ使用できます。`,
        "このコードは他の人に教えないでください。運営スタッフがこのコードを尋ねることはありません。",
        "心当たりがない場合は、このコードを入力しないでください。ログイン中の端末を第三者が操作している可能性があります。",
      ],
    });
  }

  return renderEmail(to, `${subjectPrefix(locale)}Confirm it's you`, {
    locale,
    preheader: `Your verification code is ${code} (valid for ${ttlMinutes} minutes)`,
    heading: "Verify your identity",
    intro: [
      "For your security, please verify your identity to complete this action.",
      "Enter this verification code to continue.",
    ],
    highlight: code,
    footnotes: [
      `This code is valid for ${ttlMinutes} minutes and can only be used once.`,
      "Never share this code. Our staff will never ask you for it.",
      "If you didn't request this, do not enter the code—someone may have access to a device where you are still logged in.",
    ],
  });
}
