import Link from "next/link";
import { Trans } from "@lingui/react/macro";
import { adminGet } from "@/lib/admin/admin-fetch";
import { itemName, type ListItem } from "@/lib/admin/lists/config";
import { adminLists } from "@/lib/admin/lists/server";
import { formatUpdated } from "@/lib/format";

const SHOWN = 8;

/**
 * The dashboard's latest changes (2026-12-07, user: a CMS shows what happened lately): the newest rows of 変更の記録, read
 * as that list reads them (what, which item, who, when), with the way to the whole log. Only for someone who may read the
 * log (an admin); otherwise nothing.
 */
export async function RecentActivity({ locale }: { locale: string }) {
  const meta = (await adminLists())?.find((l) => l.key === "audit");
  if (!meta) return null;
  const { status, body } = await adminGet<{ ok: true; items: ListItem[] }>("/lists/audit");
  const rows = status === 200 && body?.ok ? body.items.slice(0, SHOWN) : null;
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4 md:col-span-2 lg:col-span-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">
          <Trans>最近の変更</Trans>
        </h2>
        <Link href="/admin/audit" className="text-base font-bold text-accent underline underline-offset-4">
          <Trans>変更の記録をすべて見る</Trans>
        </Link>
      </div>
      {rows === null ? (
        <p className="text-base text-muted">
          <Trans>読み込めませんでした。</Trans>
        </p>
      ) : rows.length === 0 ? (
        <p className="text-base text-muted">
          <Trans>まだ記録がありません。</Trans>
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-lift">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3 py-2 text-base">
              <span className="font-bold">{itemName(meta, r, locale)}</span>
              {typeof r.targetName === "string" && r.targetName ? <span className="min-w-0 break-words">{r.targetName}</span> : null}
              <span className="ml-auto flex gap-3 text-sm text-muted">
                {typeof r.actorName === "string" && r.actorName ? <span>{r.actorName}</span> : null}
                <span>{formatUpdated(locale, String(r.createdAt))}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
