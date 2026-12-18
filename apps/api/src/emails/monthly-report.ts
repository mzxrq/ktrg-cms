import { renderEmail, subjectPrefix, type EmailContent, type EmailLocale } from "./layout";

/**
 * The monthly report for an admin who subscribed on the report page: the report is attached as a PDF (always in Japanese,
 * as the report is), with a link to the same month on the site. The link opens only after the admin signs in.
 */
export function buildMonthlyReportEmail(opts: { to: string; locale: EmailLocale; month: string; reportUrl: string }): EmailContent {
  const { to, locale, month, reportUrl } = opts;
  const [y, m] = month.split("-").map(Number) as [number, number];

  if (locale === "ja") {
    const heading = `月次アクセス総集計レポート（${y}年${m}月）`;
    return renderEmail(to, `${subjectPrefix(locale)}${heading}`, {
      locale,
      preheader: `${y}年${m}月のレポートをPDFで添付しています。`,
      heading,
      intro: [`${y}年${m}月の月次アクセス総集計レポートをPDFで添付しています。`, "サイト上のレポートは、管理者としてログインすると表示できます。"],
      link: { label: "サイトでレポートを開く", href: reportUrl },
      footnotes: ["配信を停止するには、月次レポートのページで「月次アクセス総集計レポートをメールで受け取る」をオフにしてください。"],
    });
  }

  const name = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
  const heading = `Monthly site access report (${name})`;
  return renderEmail(to, `${subjectPrefix(locale)}${heading}`, {
    locale,
    preheader: `The report for ${name} is attached as a PDF.`,
    heading,
    intro: [`The monthly site access report for ${name} is attached as a PDF (in Japanese).`, "To view the report on the site, sign in as an administrator."],
    link: { label: "Open the report on the site", href: reportUrl },
    footnotes: ["To stop these emails, turn off \"Subscribe to the monthly site access report\" on the monthly report page."],
  });
}
