"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { formatUpdated } from "@/lib/format";

interface Entry {
  id: string;
  action: string;
  targetType: string;
  actorUserId: string | null;
  createdAt: string;
}

/** What was done to this route and its waypoints, newest first. The log keeps ids only, so "by" is a short account id. */
export function RouteHistory({ routeId, locale }: { routeId: string; locale: string }) {
  const { t } = useLingui();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const words: Record<string, string> = {
    "route.create": t`コースを作成`,
    "route.update": t`コースを編集`,
    "route.delete": t`コースを削除`,
    "route.reorder": t`コースの順序を変更`,
    "spot.create": t`経由地を作成`,
    "spot.update": t`経由地を編集`,
    "spot.delete": t`経由地を削除`,
    "spot.publish": t`経由地を公開`,
    "spot.unpublish": t`経由地を非公開に変更`,
    "spot.reorder": t`経由地の順序を変更`,
    "spot.status.change": t`経由地の状態を変更`,
  };

  async function load() {
    if (entries) return;
    try {
      const res = await fetch(`/api/v1/admin/routes/${routeId}/history`, { credentials: "same-origin" });
      const json = (await res.json()) as { ok?: boolean; history?: Entry[] };
      if (json.ok && json.history) setEntries(json.history);
      else setFailed(true);
    } catch {
      setFailed(true);
    }
  }

  return (
    <details onToggle={(e) => e.currentTarget.open && void load()} className="rounded-2xl bg-surface p-4 sm:p-5">
      <summary className="cursor-pointer text-xl font-bold text-accent">{t`変更の履歴`}</summary>
      <div className="mt-3">
        {failed ? <p role="alert" className="text-base font-bold text-danger">{t`履歴を読み込めませんでした。`}</p> : null}
        {entries && entries.length === 0 ? <p className="text-base">{t`履歴はまだありません。`}</p> : null}
        <ul className="flex flex-col gap-1 text-base">
          {(entries ?? []).map((e) => (
            <li key={e.id} className="flex flex-wrap items-baseline gap-x-3 border-t border-line/30 py-1 first:border-t-0">
              <span className="tabular-nums text-muted">{formatUpdated(locale, e.createdAt)}</span>
              <span className="font-bold">{words[e.action] ?? e.action}</span>
              {e.actorUserId ? <span className="text-sm text-muted">{t`担当 ${e.actorUserId.slice(0, 8)}`}</span> : null}
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
