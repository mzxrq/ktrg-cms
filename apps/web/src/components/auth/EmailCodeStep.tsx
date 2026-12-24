"use client";

import { useState, type FormEvent } from "react";
import { useLingui } from "@lingui/react/macro";
import { requestEmailCode, type AuthResult } from "@/lib/auth-client";
import type { AuthFailure } from "@/lib/auth-flow";
import { AuthError, authLink, inputClass, primaryButton } from "./authUi";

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
  const [short, setShort] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setShort(code.length !== 6);
    if (code.length !== 6) return;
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
      <p className="text-lg leading-8 break-words">{t`${email} に6桁の認証コードを送信しました。`}</p>
      <label className="flex flex-col gap-2 text-lg font-bold">
        {t`認証コード`}
        <input
          value={code}
          onChange={(e) => {
            setShort(false);
            setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          maxLength={6}
          aria-invalid={short}
          className={`${inputClass} min-h-17 text-center text-3xl font-bold tracking-[0.3em]`}
        />
      </label>
      {short ? (
        <p role="alert" className="text-lg font-bold text-danger">
          {t`6桁の認証コードを入力してください。`}
        </p>
      ) : null}
      <AuthError code={error} />
      <button type="submit" disabled={busy} className={primaryButton}>
        {submitLabel}
      </button>
      <div className="flex flex-col items-start gap-1 rounded-lg bg-surface px-5 pb-3 pt-4">
        <p className="font-serif text-xl font-bold text-accent">{t`メールが届かないときは`}</p>
        <p className="text-lg leading-8">{t`迷惑メールフォルダをご確認ください。`}</p>
        <button type="button" onClick={resend} disabled={busy} className={authLink}>
          {t`認証コードを再送する`}
        </button>
        {resent ? (
          <p role="status" className="text-lg">
            {t`認証コードを再送しました。届かない場合は1分ほど待ってからお試しください。`}
          </p>
        ) : null}
        <button type="button" onClick={onBack} className={authLink}>
          {t`メールアドレスを変更する`}
        </button>
      </div>
    </form>
  );
}
