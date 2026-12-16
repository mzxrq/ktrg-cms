import type { Metadata } from "next";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { initLingui } from "@/i18n/server";
import { adminGet } from "@/lib/admin/admin-fetch";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { ReportEmailForm } from "@/components/admin/ReportEmailForm";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`月次レポートのメール（管理）`) };
}

export default async function ReportSettingsPage() {
  await initLingui();
  const { status, body } = await adminGet<{ ok: true; enabled: boolean; recipients: string[] }>("/reports/email-settings");
  const data = status === 200 && body?.ok ? body : null;
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={<Trans>月次レポートのメール</Trans>} />
      {data ? (
        <ReportEmailForm initial={{ enabled: data.enabled, recipients: data.recipients }} />
      ) : (
        <p role="alert" className="rounded-3xl bg-surface p-6 text-lg font-bold text-danger">
          {status === 403 ? <Trans>この設定は、管理者だけが変えられます。</Trans> : <Trans>読み込めませんでした。しばらくしてから、ページを開き直してください。</Trans>}
        </p>
      )}
    </div>
  );
}
