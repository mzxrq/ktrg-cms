"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, useEffect, useRef } from "react";
import { useLingui } from "@lingui/react/macro";
import { accountLocale } from "@/i18n/locales";
import { KeyIcon } from "@/components/icons";
import { logInWithPasskey, logInWithPassword, requestEmailCode, stopPasskeyAutofill, verifyEmailCode } from "@/lib/auth-client";
import { safeNextPath, type AuthFailure } from "@/lib/auth-flow";
import { AuthError, inputClass, OrDivider, primaryButton, textButton } from "./authUi";
import { EmailCodeStep } from "./EmailCodeStep";
import { GroupButton, SsoButtons } from "./SsoButtons";
import { PasswordInput } from "./PasswordInput";

/**
 * Log in on one screen, nothing to look for: the email box first (a number is mailed), the password box only after
 * 「パスワードでログイン」, then one group of the same-sized other ways (face or fingerprint, Google, LINE).
 */
/** Renew the waiting passkey suggestion before the server's 5-minute challenge runs out. */
const AUTOFILL_RENEW_MS = 4.5 * 60 * 1000;

export function LoginFlow({ next, registerHref, ssoError = null }: { next?: string; registerHref: string; ssoError?: AuthFailure | null }) {
  const { t, i18n } = useLingui();
  const router = useRouter();
  const locale = accountLocale(i18n.locale);
  const [codeSent, setCodeSent] = useState(false);
  const [withPassword, setWithPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthFailure | null>(null);
  const [passkeyError, setPasskeyError] = useState<AuthFailure | null>(null);

  const finish = () => {
    router.replace(safeNextPath(next, "/"));
    router.refresh(); // the header and pages now see the session
  };

  // A returning visitor's passkey is offered in the email box's suggestions at once (conditional UI). The server's
  // challenge lasts 5 minutes, so a waiting suggestion is renewed before it runs out; the button stops the renewing.
  const autofillTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    let live = true;
    const offer = () => {
      autofillTimer.current = setTimeout(offer, AUTOFILL_RENEW_MS);
      void logInWithPasskey(true).then((result) => {
        if (!live) return;
        if (result.ok) return finish();
        if (result.code !== "cancelled") clearTimeout(autofillTimer.current); // unsupported or a real failure: the button is still there
      });
    };
    offer();
    return () => {
      live = false;
      clearTimeout(autofillTimer.current);
      stopPasskeyAutofill();
    };
    // finish only reads the router and `next`, which do not change while this page is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function withPasskey() {
    clearTimeout(autofillTimer.current);
    setBusy(true);
    setPasskeyError(null);
    const result = await logInWithPasskey();
    if (result.ok) return finish();
    setPasskeyError(result.code);
    setBusy(false);
  }

  const ready = email.includes("@") && (!withPassword || password !== "");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    setError(null);
    if (withPassword) {
      const result = await logInWithPassword(email.trim(), password);
      if (result.ok) return finish();
      setError(result.code);
    } else {
      const result = await requestEmailCode(email.trim(), locale);
      if (result.ok) setCodeSent(true);
      else setError(result.code);
    }
    setBusy(false);
  }

  if (codeSent) {
    return (
      <EmailCodeStep
        email={email.trim()}
        locale={locale}
        submitLabel={t`ログイン`}
        onBack={() => setCodeSent(false)}
        onSubmit={async (code) => {
          const result = await verifyEmailCode(email.trim(), code);
          if (result.ok) finish();
          return result;
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <label className="flex flex-col gap-2 text-lg font-bold">
          {t`メールアドレス`}
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete={withPassword ? "username webauthn" : "email webauthn"}
            inputMode="email"
            maxLength={254}
            placeholder="name@example.com"
            className={inputClass}
          />
        </label>
        {withPassword ? (
          <PasswordInput label={t`パスワード`} value={password} onChange={setPassword} autoComplete="current-password" autoFocus />
        ) : (
          <p className="-mt-2 text-base text-muted">{t`ログイン用の認証コードをメールでお送りします。`}</p>
        )}
        <AuthError code={error} />
        <button type="submit" disabled={busy || !ready} className={primaryButton}>
          {withPassword ? t`ログイン` : t`認証コードを送信`}
        </button>
        {/* A forgotten password needs no reset of its own: the mailed number logs in, and the settings set a new one. */}
        <button
          type="button"
          aria-expanded={withPassword}
          onClick={() => {
            setError(null);
            setPassword("");
            setWithPassword(!withPassword);
          }}
          className={textButton}
        >
          {withPassword ? t`メールの認証コードでログイン` : t`パスワードでログイン`}
        </button>
      </form>
      <OrDivider />
      <SsoButtons returnTo={safeNextPath(next, "/")} initialError={ssoError}>
        <GroupButton icon={<KeyIcon />} label={t`パスキー（顔・指紋）でログイン`} onClick={() => void withPasskey()} disabled={busy} />
        <AuthError code={passkeyError} />
      </SsoButtons>
      <p className="text-lg">
        {t`はじめての方は`}{" "}
        <Link href={registerHref} className="tap-target inline-flex items-center font-bold text-accent underline underline-offset-4">
          {t`新規登録`}
        </Link>
      </p>
    </div>
  );
}
