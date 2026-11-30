"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { AuthError, secondaryButton } from "@/components/auth/authUi";
import { failureFromApi, type AuthFailure } from "@/lib/auth-flow";
import { readJson } from "@/lib/read-json";

/** Settings: download a copy of one's own data (GET /me/export) as a file. The server allows 5 a quarter hour. */
export function DataDownload() {
  const { t } = useLingui();
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState(false);
  const [error, setError] = useState<AuthFailure | null>(null);

  async function download() {
    setBusy(true);
    setLimit(false);
    setError(null);
    try {
      const res = await fetch("/api/v1/me/export", { credentials: "same-origin" });
      if (res.status === 429) return setLimit(true);
      if (!res.ok) return setError(failureFromApi(res.status, await readJson(res)));
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = "katsuragi-my-data.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000); // after the browser has taken the file
    } catch {
      setError("network");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-4 flex flex-col gap-2">
      <button type="button" onClick={() => void download()} disabled={busy} aria-busy={busy} className={secondaryButton}>
        {t`自分のデータをダウンロード`}
      </button>
      <p className="text-base leading-7 text-muted">{t`プロフィール・スタンプ履歴・ブックマーク・コメントをファイルで保存できます。`}</p>
      {limit ? (
        <p role="alert" className="rounded-xl border-2 border-danger p-3 text-lg font-bold text-danger">
          {t`ダウンロード回数の上限に達しました。15分ほど待ってからもう一度お試しください。`}
        </p>
      ) : null}
      <AuthError code={error} />
    </div>
  );
}
