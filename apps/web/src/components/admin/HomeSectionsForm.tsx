"use client";

import { versionFrom, withVersion } from "@/lib/admin/setting-version";
import { useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { useUnsavedGuard } from "./useUnsavedGuard";
import { AdminSaveBar } from "./AdminSaveBar";
import { useErrorMessages } from "@/components/useErrorMessages";
import { errorKeyFromApi, isServerCode } from "@/lib/api-error";
import { confirmDialog } from "@/components/ConfirmDialog";
import { showToast } from "@/lib/admin/toast";
import { readJson } from "@/lib/read-json";

/** 管理 > ページ > ホーム: which optional sections visitors see. Each one is off until it is turned on here. */
export function HomeSectionsForm({ initial, version: readVersion }: { initial: { tourism: boolean; pinnedJourney: boolean }; version?: string | null }) {
  const { t } = useLingui();
  const messages = useErrorMessages();
  const [saved, setSaved] = useState(initial);
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(readVersion);
  const dirty = s.tourism !== saved.tourism || s.pinnedJourney !== saved.pinnedJourney;
  useUnsavedGuard(dirty);

  async function save() {
    if (!(await confirmDialog({ title: t`サイトに反映しますか？`, body: t`この設定は、本番のサイトにすぐ反映されます。保存しますか？`, yes: t`保存する` }))) return;
    setBusy(true);
    showToast(null);
    try {
      const res = await fetch(withVersion("/api/v1/admin/settings/home-sections", version), {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tourism: s.tourism, pinnedJourney: s.pinnedJourney }),
      });
      const json = await readJson<{ ok?: unknown; error?: unknown }>(res);
      if (res.ok && json?.ok === true) {
        setSaved(s);
        setVersion(versionFrom(json));
        showToast({ kind: "ok", text: t`保存しました。` });
      } else {
        showToast({ kind: "error", text: messages[json?.ok === false && isServerCode(json.error) ? json.error : errorKeyFromApi(res.status, json)] });
      }
    } catch {
      showToast({ kind: "error", text: messages.network });
    }
    setBusy(false);
  }

  return (
    <section aria-labelledby="home-sections" className="flex flex-col gap-4 rounded-3xl bg-surface p-5">
      <h2 id="home-sections" className="text-2xl font-bold">
        {t`ホームページの表示`}
      </h2>
      <label className="tap-target flex items-start gap-3 text-lg">
        <input type="checkbox" checked={s.tourism} onChange={(e) => { showToast(null); setS({ ...s, tourism: e.target.checked }); }} className="mt-1.5 size-6 accent-[var(--color-brand)]" />
        <span>
          <span className="block font-bold">{t`観光情報（観光・グルメ・お土産・体験・宿泊）を表示する`}</span>
          <span className="block text-base text-muted">{t`リンク先のページが用意できてから、オンにしてください。オフの間は、ホームページに出ません。`}</span>
        </span>
      </label>
      {/* The older pinned journey, kept as a way back (2026-11-18). Folded: most admins never need it. Open when it is on. */}
      <details open={initial.pinnedJourney} className="rounded-2xl border border-line p-4">
        <summary className="tap-target flex cursor-pointer items-center text-lg font-bold">{t`詳細設定`}</summary>
        <label className="tap-target mt-2 flex items-start gap-3 text-lg">
          <input type="checkbox" checked={s.pinnedJourney} onChange={(e) => { showToast(null); setS({ ...s, pinnedJourney: e.target.checked }); }} className="mt-1.5 size-6 accent-[var(--color-brand)]" />
          <span>
            <span className="block font-bold">{t`初回訪問時のトップページをスライド形式（画面固定で切り替え）で表示する`}</span>
            <span className="block text-base text-muted">{t`オフ（標準）の場合は通常のスクロール表示になります。`}</span>
          </span>
        </label>
      </details>
      <AdminSaveBar dirty={dirty} canSave busy={busy} inPlace onSave={() => void save()} onDiscard={() => setS(saved)} />
    </section>
  );
}
