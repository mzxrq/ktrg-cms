import type { Metadata } from "next";
import { Trans } from "@lingui/react/macro";
import type { MonthlyReport as Report } from "@ktrg/api"; // type only: nothing from the API is bundled
import { initLingui } from "@/i18n/server";
import { readJson } from "@/lib/read-json";
import { MonthlyReportIn } from "@/components/admin/MonthlyReport";

export const metadata: Metadata = { title: "月次アクセス総集計レポート", robots: { index: false, follow: false } };

// The admin look and light colours, as on the admin report page (AdminShell sets these for signed-in admins).
const look = "var h=document.documentElement;h.dataset.theme='light';h.dataset.admin='comfortable'";

/**
 * The monthly report for the scheduler's Chrome to save as a PDF (reports/report-mail.ts, monthly-report.yml). No session: the
 * one-time print link in the address is the only key, passed to the API in a header and used up there on the first read, so the
 * address is worthless once the PDF is made. Anything else shows a plain error, which the job sees as a failed print.
 */
export default async function ReportPrintPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const i18n = await initLingui();
  const { token } = await searchParams;
  let report: Report | null = null;
  if (token && /^[A-Za-z0-9_-]{20,100}$/.test(token)) {
    try {
      const res = await fetch(`${process.env.API_ORIGIN ?? "http://localhost:3001"}/api/v1/report-print`, {
        headers: { "x-print-token": token },
        cache: "no-store",
        signal: AbortSignal.timeout(30_000), // GA4 is asked too
      });
      const body = await readJson<({ ok: true } & Report) | null>(res);
      if (res.ok && body?.ok) report = body;
    } catch {
      // The API is not reachable: the error below.
    }
  }
  return (
    <main id="main" className="mx-auto max-w-6xl p-6">
      <script dangerouslySetInnerHTML={{ __html: look }} />
      {report ? (
        <MonthlyReportIn report={report} adminLocale={i18n.locale} controls={null} />
      ) : (
        <p role="alert" data-print-failed className="text-lg font-bold">
          <Trans>レポートを読み込めませんでした。リンクの有効期限が切れているか、すでに使用されています。</Trans>
        </p>
      )}
    </main>
  );
}
