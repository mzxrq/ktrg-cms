"use client";

import { useState, type FormEvent } from "react";
import { useLingui } from "@lingui/react/macro";
import { requestEmailCode, type AuthResult } from "@/lib/auth-client";
import type { AuthFailure } from "@/lib/auth-flow";
import { AuthError, inputClass, primaryButton, secondaryButton } from "./authUi";

/**
 * The second half of signing in by email: the 6-digit number that was mailed. `onSubmit` runs the
 * actual check (login or register); this only collects the number and offers to send it again.
 */
export function EmailCodeStep({
  email,
  locale,
  submitLabel,
  onSubmit,
  onBack,
}: {
  email: string;
  locale: "ja" | "en";
  submitLabel: string;
  onSubmit: (code: string) => Promise<AuthResult>;
  onBack: () => void;
}) {
  const { t } = useLingui();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthFailure | null>(null);
  const [resent, setResent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^[0-9]{6}$/.test(code) || busy) return;
    setBusy(true);
    setError(null);
    const result = await onSubmit(code);
    // On success the caller moves to the next page; only a failure comes back here.
    if (!result.ok) {
      setError(result.code);
      setBusy(false);
    }
  }

  async function resend() {
    setBusy(true);
    setError(null);
    const result = await requestEmailCode(email, locale);
    setBusy(false);
    if (result.ok) setResent(true);
    else setError(result.code);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      <p className="text-lg">{t`${email} に6桁の認証コードを送信しました。`}</p>
      <p className="text-lg">{t`メールに届いた認証コードを確認し、この画面に入力してください。届かない場合は迷惑メールフォルダもご確認ください。`}</p>
      <label className="flex flex-col gap-2 text-lg font-bold">
        {t`認証コード`}
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          maxLength={6}
          placeholder="123456"
          className={`${inputClass} text-center text-3xl tracking-[0.3em]`}
        />
      </label>
      <AuthError code={error} />
      {resent ? (
        <p role="status" className="text-lg">
          {t`認証コードを再送しました。届かない場合は1分ほど待ってからお試しください。`}
        </p>
      ) : null}
      <div className="flex flex-col gap-3">
        <button type="submit" disabled={busy || code.length !== 6} className={primaryButton}>
          {submitLabel}
        </button>
        <button type="button" onClick={resend} disabled={busy} className={secondaryButton}>
          {t`認証コードを再送する`}
        </button>
        <button type="button" onClick={onBack} className={`${secondaryButton} border-line`}>
          {t`メールアドレスを変更する`}
        </button>
      </div>
    </form>
  );
}
