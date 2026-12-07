import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { AdminBack } from "@/components/admin/AdminBack";
import { AdminHistory } from "@/components/admin/AdminHistory";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { initLingui } from "@/i18n/server";
import { pick } from "@/lib/admin/lists/config";
import { listMetaOr404 } from "@/lib/admin/lists/server";

export async function generateMetadata({ params }: { params: Promise<{ list: string }> }): Promise<Metadata> {
  const i18n = await initLingui();
  const title = pick((await listMetaOr404((await params).list)).title, i18n.locale);
  return { title: i18n._(msg`${title}のゴミ箱（管理）`) };
}

/** A list's deleted rows, kept 30 days (2026-12-07); only a list with history has one. */
export default async function ListTrashPage({ params }: { params: Promise<{ list: string }> }) {
  const i18n = await initLingui();
  const meta = await listMetaOr404((await params).list);
  if (!meta.history) notFound();
  const title = pick(meta.title, i18n.locale);
  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <AdminBack href={`/admin/${meta.key}`}>
        <Trans>一覧へ戻る</Trans>
      </AdminBack>
      <AdminPageHeader title={i18n._(msg`${title}のゴミ箱`)} intro={i18n._(msg`削除したものは30日のあいだここに残り、元に戻せます。`)} />
      <AdminHistory meta={meta} locale={i18n.locale} />
    </div>
  );
}
