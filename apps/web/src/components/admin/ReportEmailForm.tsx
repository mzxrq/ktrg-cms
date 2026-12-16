"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { Field, inputClass } from "./fields";
import { showToast } from "@/lib/admin/toast";

type Settings = { enabled: boolean; recipients: string[] };

/** The monthly report email: on or off (off until an admin turns it on), who gets it, and a test to oneself. */
export function ReportEmailForm({ initial }: { initial: Settings }) {
  const { t } = useLingui();
  const [enabled, setEnabled] = useState(initial.enabled);
  const [text, setText] = useState(initial.recipients.join("\n"));
  const [busy, setBusy] = useState(false);
  const recipients = text.split(/[\s,]+/).filter(Boolean);

  async function send(path: string, init: RequestInit, ok: string, failed: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/admin/reports/${path}`, { credentials: "same-origin", ...init });
      showToast(res.ok ? { kind: "ok", text: ok } : { kind: "error", text: failed });
    } catch {
      showToast({ kind: "error", text: failed });
    }
    setBusy(false);
  }

  function save() {
    if (enabled && recipients.length === 0) return showToast({ kind: "error", text: t`送るときは、メールアドレスを1つ以上入れてください。` });
    void send("email-settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled, recipients }) }, t`保存しました。`, t`保存できませんでした。メールアドレスを確かめてください（10件まで）。`);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="flex max-w-xl flex-col gap-6"
    >
      <label className="tap-target flex items-center gap-3 text-lg font-bold">
        <input type="checkbox" role="switch" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-6 accent-[var(--color-brand)]" />
        {t`自動で送る`}
        <span className="font-normal text-muted">{enabled ? t`オン` : t`オフ`}</span>
      </label>
      <Field label={t`送り先（1行に1つ）`} htmlFor="report-recipients" hint={t`毎月1日に、前の月のレポートを送ります。オンにしても、すでに終わった月の分は送りません。送り先どうしには、お互いのアドレスが見えます。`}>
        <textarea id="report-recipients" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="manager@example.com" className={`${inputClass} !rounded-2xl py-2`} />
      </Field>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy} className="tap-target rounded-full bg-ink px-6 text-lg font-bold text-paper disabled:opacity-60">
          {t`保存`}
        </button>
        <button type="button" disabled={busy} onClick={() => void send("email-test", { method: "POST" }, t`あなたのメールアドレスに送りました。`, t`送れませんでした。`)} className="tap-target rounded-full border border-line px-6 text-lg font-bold disabled:opacity-60">
          {t`自分にテストを送る`}
        </button>
      </div>
    </form>
  );
}
