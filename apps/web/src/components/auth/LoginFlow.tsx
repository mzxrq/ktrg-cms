"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useLingui } from "@lingui/react/macro";
import { accountLocale } from "@/i18n/locales";
import { KeyIcon } from "@/components/icons";
import { logInWithPasskey, logInWithPassword, requestEmailCode, stopPasskeyAutofill, verifyEmailCode, type SsoProvider } from "@/lib/auth-client";
import { safeNextPath, type AuthFailure } from "@/lib/auth-flow";
import { lastLogin, rememberLogin, type LoginWay } from "@/lib/last-login";
import { AuthError, authLink, authTitle, EmailField, isEmail, OrDivider, primaryButton } from "./authUi";
import { EmailCodeStep } from "./EmailCodeStep";
import { GroupButton, SSO_NAMES, SsoButtons } from "./SsoButtons";
import { PasswordInput } from "./PasswordInput";

/** Renew the waiting passkey suggestion before the server's 5-minute challenge runs out. */
const AUTOFILL_RENEW_MS = 4.5 * 60 * 1000;

const nothingToWatch = () => () => {};

/**
 * Log in on one screen: how this browser came in last time, then the ways that need no typing (LINE, Google, face or
 * fingerprint), then the email box (a number is mailed); the password box opens only after 「パスワードでログイン」.
 */
export function LoginFlow({ next, registerHref, ssoError = null, providers }: { next?: string; registerHref: string; ssoError?: AuthFailure | null; providers: readonly SsoProvider[] }) {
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

  const [missing, setMissing] = useState<"email" | "password" | null>(null);
  // Read in the browser only; the server draws no reminder. A failed trip to LINE or Google was not a login.
  const last = useSyncExternalStore(nothingToWatch, lastLogin, () => null);
  useEffect(() => {
    if (ssoError) rememberLogin(null);
  }, [ssoError]);
  const wayNames: Record<LoginWay, string> = { ...SSO_NAMES, passkey: t`顔・指紋`, email: t`メール`, password: t`パスワード` };

  const finish = (way: LoginWay) => {
    rememberLogin(way);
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
        if (result.ok) return finish("passkey");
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
    if (result.ok) return finish("passkey");
    setPasskeyError(result.code);
    setBusy(false);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const lacks = !isEmail(email) ? "email" : withPassword && !password ? "password" : null;
    setMissing(lacks);
    if (lacks) return;
    setBusy(true);
    setError(null);
    if (withPassword) {
      const result = await logInWithPassword(email.trim(), password);
      if (result.ok) return finish("password");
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
      <div className="flex flex-col gap-5">
        <h1 className={authTitle}>{t`認証コードの入力`}</h1>
        <EmailCodeStep
          email={email.trim()}
          locale={locale}
          submitLabel={t`ログイン`}
          onBack={() => setCodeSent(false)}
          onSubmit={async (code) => {
            const result = await verifyEmailCode(email.trim(), code);
            if (result.ok) finish("email");
            return result;
          }}
        />
      </div>
    );
  }

  const lastWay = last && !ssoError ? wayNames[last] : null;
  return (
    <div className="flex flex-col gap-6">
      <h1 className={authTitle}>{t`ログイン`}</h1>
      <div className="flex flex-col gap-3">
        {lastWay ? <p className="text-lg font-bold">{t`前回は${lastWay}でログインしました。`}</p> : null}
        <SsoButtons providers={providers} returnTo={safeNextPath(next, "/")} initialError={ssoError}>
          <GroupButton icon={<KeyIcon />} label={t`顔・指紋でログイン`} onClick={() => void withPasskey()} disabled={busy} />
          <AuthError code={passkeyError} />
        </SsoButtons>
      </div>
      <OrDivider />
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <EmailField
          value={email}
          onChange={setEmail}
          autoComplete={withPassword ? "username webauthn" : "email webauthn"}
          hint={withPassword ? undefined : t`6桁の認証コードをメールでお送りします。`}
          missing={missing === "email"}
        />
        {withPassword ? <PasswordInput label={t`パスワード`} value={password} onChange={setPassword} autoComplete="current-password" autoFocus /> : null}
        {withPassword && missing === "password" ? (
          <p role="alert" className="-mt-2 text-lg font-bold text-danger">
            {t`パスワードを入力してください。`}
          </p>
        ) : null}
        <AuthError code={error} />
        <button type="submit" disabled={busy} className={primaryButton}>
          {withPassword ? t`ログイン` : t`認証コードを送信`}
        </button>
        {/* A forgotten password needs no reset of its own: the mailed number logs in, and the settings set a new one. */}
        <button
          type="button"
          aria-expanded={withPassword}
          onClick={() => {
            setError(null);
            setMissing(null);
            setPassword("");
            setWithPassword(!withPassword);
          }}
          className={authLink}
        >
          {withPassword ? t`メールの認証コードでログイン` : t`パスワードでログイン`}
        </button>
      </form>
      <p className="flex flex-wrap items-center gap-x-2 border-t border-line/60 pt-3 text-lg">
        {t`はじめての方は`}
        <Link href={registerHref} className={authLink}>
          {t`新規登録`}
        </Link>
      </p>
    </div>
  );
}
