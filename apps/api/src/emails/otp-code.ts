import { SITE } from "../lib/site";
import { renderEmail, subjectPrefix, type EmailContent, type EmailLocale } from "./layout";

/** The one-time login code. It carries no link: the code is typed on the page that asked for it. */
export function buildOtpEmail(opts: {
  to: string;
  locale: EmailLocale;
  code: string;
  ttlMinutes: number;
}): EmailContent {
  const { to, locale, code, ttlMinutes } = opts;

  if (locale === "ja") {
    return renderEmail(to, `${subjectPrefix(locale)}確認番号`, {
      locale,
      preheader: `認証コードは ${code} です（${ttlMinutes}分間有効）`,
      heading: "認証コード",
      intro: [`${SITE.name.ja}にログインするには、次の認証コードを入力してください。`],
      highlight: code,
      footnotes: [
        `このコードは${ttlMinutes}分間有効で、1回のみ使用できます。`,
        "このコードは他の人に教えないでください。運営スタッフがこのコードを尋ねることはありません。",
        "心当たりがない場合は、このメールを無視してください。アカウントは変更されません。",
      ],
    });
  }

  return renderEmail(to, `${subjectPrefix(locale)}Your verification code`, {
    locale,
    preheader: `Your verification code is ${code} (valid for ${ttlMinutes} minutes)`,
    heading: "Your verification code",
    intro: [`Enter this verification code to log in to ${SITE.name.en}.`],
    highlight: code,
    footnotes: [
      `This code is valid for ${ttlMinutes} minutes and can only be used once.`,
      "Never share this code. Our staff will never ask you for it.",
      "If you did not request it, you can ignore this email. Nothing on your account has changed.",
    ],
  });
}
