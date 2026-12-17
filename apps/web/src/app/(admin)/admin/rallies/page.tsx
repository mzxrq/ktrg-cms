import type { Metadata } from "next";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { RallyList } from "@/components/admin/RallyList";
import { initLingui } from "@/i18n/server";
import { adminGet } from "@/lib/admin/admin-fetch";
import type { AdminRally } from "@/lib/admin/types";
import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`ラリー（管理）`) };
}

export default async function AdminRalliesPage() {
  const i18n = await initLingui();
  const { status, body } = await adminGet<{ ok: true; rallies: AdminRally[] }>("/rallies");
  const rallies = status === 200 && body?.ok ? body.rallies : null;

  return (
    <div className="flex max-w-6xl flex-col gap-5">
      <AdminPageHeader title={<Trans>ラリー</Trans>} intro={i18n._(msg`ラリーはコース単位または経由地単位で作成できます。名称を選択すると、名称・公開状態・構成内容を編集できます。`)}>
        <Link href="/admin/rallies/new" className="tap-target inline-flex items-center rounded-full bg-create px-5 text-lg font-bold text-on-create">
          <Trans>新しいラリー</Trans>
        </Link>
      </AdminPageHeader>
      {rallies ? (
        <RallyList initial={rallies} locale={i18n.locale} />
      ) : (
        <p role="alert" className="rounded-2xl bg-surface p-6 text-lg font-bold text-danger">
          <Trans>ラリーを読み込めませんでした。時間をおいてページを再読み込みしてください。</Trans>
        </p>
      )}
    </div>
  );
}
