"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { AuthError, EmailField, inputClass, isEmail, primaryButton } from "@/components/auth/authUi";
import { TickIcon } from "@/components/icons";
import { api } from "@/lib/api";
import { apiFailure } from "@/lib/auth-client";
import { formatPublicId, NAME_MAX, type AuthFailure } from "@/lib/auth-flow";

const MAX = 2000;

/** Write to the staff. The answer comes by email, so the address is needed; what a signed-in visitor already gave is filled in. */
export function ContactForm({ name: knownName, email: knownEmail, publicId }: { name: string | null; email: string | null; publicId: string | null }) {
  const { t } = useLingui();
  const [name, setName] = useState(knownName ?? "");
  const [email, setEmail] = useState(knownEmail ?? "");
  const [message, setMessage] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthFailure | null>(null);
  const [sent, setSent] = useState(false);
  const noMessage = message.trim() === "";

  async function send() {
    setTried(true);
    setError(null);
    if (busy || noMessage || !isEmail(email)) return;
    setBusy(true);
    try {
      const res = await api.contact.post({ email: email.trim(), message, ...(name.trim() ? { name: name.trim() } : {}), ...(publicId ? { publicId } : {}) });
      if (res.error) setError(apiFailure(res.error));
      else setSent(true);
    } catch {
      setError("network");
    }
    setBusy(false);
  }

  if (sent) {
    return (
      <div role="status" className="flex flex-col gap-3 rounded-lg border-2 border-moss bg-paper p-4">
        <p className="flex items-center gap-3 text-lg font-bold text-moss">
          <TickIcon size={28} />
          {t`お問い合わせを送信しました`}
        </p>
        <p className="break-words text-lg leading-8">{t`${email.trim()} 宛てに、担当者よりメールでご連絡いたします。`}</p>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
      className="flex flex-col gap-6"
    >
      <label className="flex flex-col gap-2 text-lg font-bold">
        {t`お名前（任意）`}
        <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={NAME_MAX} className={inputClass} />
      </label>
      <EmailField value={email} onChange={setEmail} autoComplete="email" hint={t`このアドレスに回答をお送りします。`} missing={tried && !isEmail(email)} />
      <div className="flex flex-col gap-2">
        <label className="flex flex-col gap-2 text-lg font-bold">
          {t`お問い合わせ内容`}
          <textarea
            rows={7}
            maxLength={MAX}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            aria-invalid={tried && noMessage}
            aria-describedby="message-note"
            className={`${inputClass} py-3 font-normal leading-8`}
          />
        </label>
        <p id="message-note" role={tried && noMessage ? "alert" : undefined} className={tried && noMessage ? "text-lg font-bold text-danger" : "text-base text-muted tabular-nums"}>
          {tried && noMessage ? t`お問い合わせ内容を入力してください。` : `${message.length} / ${MAX}`}
        </p>
      </div>
      {publicId ? <p className="text-base leading-7 text-muted">{t`プロフィールのID（${formatPublicId(publicId)}）も一緒に送信されます。`}</p> : null}
      <AuthError code={error} />
      <button type="submit" disabled={busy} className={primaryButton}>
        {busy ? t`送信中…` : t`送信する`}
      </button>
    </form>
  );
}
