"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { Check } from "./fields";
import { useErrorMessages } from "@/components/useErrorMessages";
import { errorKeyFromApi, isServerCode } from "@/lib/api-error";
import { showToast } from "@/lib/admin/toast";
import { readJson } from "@/lib/read-json";

/** The admin's own choice to get the monthly report by email (a PDF on the 1st of each month); saved as soon as it changes. */
export function ReportSubscription({ initial }: { initial: boolean }) {
  const { t } = useLingui();
  const messages = useErrorMessages();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function change(next: boolean) {
    setBusy(true);
    showToast(null);
    try {
      const res = await fetch("/api/v1/admin/report/subscription", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subscribed: next }),
      });
      const json = await readJson<{ ok?: unknown; error?: unknown }>(res);
      if (res.ok && json?.ok === true) {
        setOn(next);
        showToast({ kind: "ok", text: next ? t`毎月1日に、前月のレポートをメールでお送りします。` : t`レポートのメール配信を停止しました。` });
      } else {
        showToast({ kind: "error", text: messages[json?.ok === false && isServerCode(json.error) ? json.error : errorKeyFromApi(res.status, json)] });
      }
    } catch {
      showToast({ kind: "error", text: messages.network });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Check id="report-subscription" checked={on} disabled={busy} onChange={(v) => void change(v)}>
      {t`月次アクセス総集計レポートをメールで受け取る`}
    </Check>
  );
}
