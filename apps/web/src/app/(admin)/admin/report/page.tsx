import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import type { MonthlyReport as Report } from "@ktrg/api"; // type only: nothing from the API is bundled
import { initLingui } from "@/i18n/server";
import { adminGet } from "@/lib/admin/admin-fetch";
import { monthsBetween } from "@/lib/admin/report";
import { todayInJapan } from "@/lib/notices";
import { getViewer } from "@/lib/viewer";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { MonthlyReportIn, MonthSelect, PrintButton } from "@/components/admin/MonthlyReport";
import { ReportSubscription } from "@/components/admin/ReportSubscription";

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
  const subscription = await adminGet<{ ok: true; subscribed: boolean } | null>("/report/subscription");
  const subscribed = subscription.status === 200 && subscription.body?.ok ? subscription.body.subscribed : null;
  // The choices: from the first month with a registration or stamp (nothing earlier to report; both lists hold every month up
  // to the report's) to this month, newest first.
  const thisMonth = todayInJapan().slice(0, 7);
  const shown = report?.month ?? asked ?? thisMonth;
  const firstMonth = [...(report?.signups ?? []), ...(report?.stamps ?? [])].reduce((a, s) => (s.month < a ? s.month : a), shown < thisMonth ? shown : thisMonth);
  const monthLabel = new Intl.DateTimeFormat(i18n.locale, { year: "numeric", month: "long", timeZone: "UTC" });

  const monthForm = (
    <form method="get" className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-base font-bold">
        <Trans>月</Trans>
        <MonthSelect name="month" defaultValue={shown} className="tap-target rounded-full border border-line bg-paper px-3 text-lg font-normal">
          {monthsBetween(firstMonth, thisMonth).map((m) => (
            <option key={m} value={m}>
              {`${monthLabel.format(new Date(`${m}-01T00:00:00Z`))}${m === thisMonth ? i18n._(msg`（集計中）`) : ""}`}
            </option>
          ))}
        </MonthSelect>
      </label>
      <noscript>
        <button type="submit" className="tap-target rounded-full bg-ink px-6 text-lg font-bold text-paper">
          <Trans>表示する</Trans>
        </button>
      </noscript>
    </form>
  );
  // Unread (the API did not answer): left off the page rather than shown in a state that may be wrong.
  const controls = (
    <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
      {monthForm}
      {subscribed === null ? null : <ReportSubscription initial={subscribed} />}
    </div>
  );

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <div className="print:hidden">
        <AdminPageHeader title={<Trans>月次レポート</Trans>} intro={i18n._(msg`アクセス（サイト独自の集計とGoogle アナリティクス）と、登録ユーザー・スタンプの数を月ごとにまとめます。「印刷・PDFで保存」で、PDFとして保存できます。`)}>
          {report ? <PrintButton /> : null}
        </AdminPageHeader>
      </div>
      {report ? (
        <MonthlyReportIn report={report} adminLocale={i18n.locale} controls={controls} />
      ) : (
        <>
          <div className="print:hidden">{controls}</div>
          <p role="alert" className="rounded-2xl bg-surface p-6 text-lg font-bold text-danger">
            <Trans>読み込めませんでした。時間をおいてページを再読み込みしてください。</Trans>
          </p>
        </>
      )}
    </div>
  );
}
