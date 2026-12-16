import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import type { MonthlyReport as Report } from "@ktrg/api"; // type only: nothing from the API is bundled
import { initLingui } from "@/i18n/server";
import { adminGet } from "@/lib/admin/admin-fetch";
import { getViewer } from "@/lib/viewer";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { MonthlyReport, PrintButton } from "@/components/admin/MonthlyReport";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`月次レポート`) };
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

// The monthly report for the manager (admins only, like its API). Without a month: the last full month.
export default async function ReportPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const i18n = await initLingui();
  const viewer = await getViewer();
  if (viewer.role !== "admin") redirect("/admin/routes");
  const q = await searchParams;
  const asked = q.month && MONTH.test(q.month) ? q.month : null;
  const { status, body } = await adminGet<({ ok: true } & Report) | null>(`/report${asked ? `?month=${asked}` : ""}`);
  const report = status === 200 && body?.ok ? body : null;
  // The first month with a registration or stamp: nothing earlier to report. Both lists hold every month up to the report's.
  const firstMonth = report ? [...report.signups, ...report.stamps].reduce<string | undefined>((a, s) => (a && a <= s.month ? a : s.month), undefined) : undefined;

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <div className="flex flex-col gap-4 print:hidden">
        <AdminPageHeader title={<Trans>月次レポート</Trans>} intro={i18n._(msg`アクセス（GA4）と、登録ユーザー・スタンプの数を月ごとにまとめます。「印刷・PDFで保存」で、PDFとして保存できます。`)}>
          {report ? <PrintButton /> : null}
        </AdminPageHeader>
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-base font-bold">
            <Trans>月</Trans>
            <input type="month" name="month" defaultValue={report?.month ?? asked ?? ""} min={firstMonth} required className="tap-target rounded-full border border-line bg-paper px-3 text-lg font-normal" />
          </label>
          <button type="submit" className="tap-target rounded-full bg-ink px-6 text-lg font-bold text-paper">
            <Trans>表示する</Trans>
          </button>
        </form>
      </div>
      {report ? (
        <MonthlyReport report={report} />
      ) : (
        <p role="alert" className="rounded-2xl bg-surface p-6 text-lg font-bold text-danger">
          <Trans>読み込めませんでした。しばらくしてから、ページを開き直してください。</Trans>
        </p>
      )}
    </div>
  );
}
