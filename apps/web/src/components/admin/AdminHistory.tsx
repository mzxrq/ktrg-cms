"use client";

import { useEffect, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { confirmDialog } from "@/components/ConfirmDialog";
import { useErrorMessages } from "@/components/useErrorMessages";
import { itemName, type ListItem, type ListMeta } from "@/lib/admin/lists/config";
import { listRequest } from "@/lib/admin/lists/list-client";
import { showToast } from "@/lib/admin/toast";
import { formatDayTime } from "@/lib/format";

/** A kept copy as GET .../versions and .../trash send it. */
type Kept = { id: string; itemId: string; actorName: string | null; createdAt: string; item: ListItem };

/**
 * 履歴 under a form (`itemId`: its earlier versions, restored in place) or a list's ゴミ箱 (no `itemId`: deleted rows,
 * restored as new rows). One component for both (2026-12-07); the API keeps 30 versions a row and the trash 30 days.
 */
export function AdminHistory({ meta, locale, itemId, onRestored }: { meta: ListMeta; locale: string; itemId?: string; onRestored?: (item: ListItem) => void }) {
  const { t } = useLingui();
  const messages = useErrorMessages();
  const [rows, setRows] = useState<Kept[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const path = itemId ? `${meta.key}/${itemId}/versions` : `${meta.key}/trash`;

  const [round, setRound] = useState(0); // bumped to read the list again after a restore
  useEffect(() => {
    let live = true;
    void listRequest<{ items: Kept[] }>("GET", path).then((res) => {
      if (!live) return;
      setFailed(!res.ok);
      setRows(res.ok ? res.data.items : []);
    });
    return () => {
      live = false;
    };
  }, [path, round]);

  async function restore(k: Kept) {
    const name = itemName(meta, k.item, locale);
    if (!(await confirmDialog({ title: t`元に戻しますか？`, body: itemId ? t`${formatDayTime(locale, k.createdAt)}の内容に戻します。いまの内容は履歴に残ります。` : t`「${name}」を元に戻します。`, yes: t`元に戻す` }))) return;
    setBusy(true);
    // The row's current save time, read now, so the restore is checked against the latest save.
    const now = itemId ? await listRequest<{ item: ListItem }>("GET", `${meta.key}/${itemId}`) : null;
    if (now && !now.ok) {
      setBusy(false);
      showToast({ kind: "error", text: messages[now.key] });
      return;
    }
    const res = itemId
      ? await listRequest<{ item: ListItem }>("POST", `${meta.key}/${itemId}/versions/${k.id}/restore`, { updatedAt: now!.ok ? now!.data.item.updatedAt : "" })
      : await listRequest<{ item: ListItem }>("POST", `${meta.key}/trash/${k.id}/restore`);
    setBusy(false);
    if (!res.ok) {
      showToast({ kind: "error", text: messages[res.key] });
      return;
    }
    showToast({ kind: "ok", text: t`元に戻しました` });
    onRestored?.(res.data.item);
    setRound((n) => n + 1);
  }

  if (rows === null) return <p className="text-base text-muted">{t`読み込み中…`}</p>;
  if (failed) return <p role="alert" className="text-base font-bold text-danger">{t`読み込めませんでした。しばらくしてから、開き直してください。`}</p>;
  if (rows.length === 0) return <p className="text-base text-muted">{itemId ? t`まだ変更の履歴はありません。` : t`ゴミ箱は空です。`}</p>;
  return (
    <ul className="flex flex-col divide-y divide-line rounded-md border border-line">
      {rows.map((k) => (
        <li key={k.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold">{itemName(meta, k.item, locale)}</p>
            <p className="text-sm text-muted">
              {formatDayTime(locale, k.createdAt)}
              {k.actorName ? ` ・ ${k.actorName}` : ""}
            </p>
          </div>
          <button type="button" disabled={busy} onClick={() => void restore(k)} className="tap-target rounded-md border border-line px-4 text-base font-bold disabled:opacity-50">
            {t`元に戻す`}
          </button>
        </li>
      ))}
    </ul>
  );
}
