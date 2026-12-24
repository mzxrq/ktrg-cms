"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLingui } from "@lingui/react/macro";
import { accountLocale } from "@/i18n/locales";
import { KeyIcon, TickIcon } from "@/components/icons";
import { RoutePhoto } from "@/components/RoutePhoto";
import { requestEmailCode, signUpWithPasskey, verifyEmailCode, type SignupProfile, type SsoProvider } from "@/lib/auth-client";
import { hasName, safeNextPath, type AuthFailure } from "@/lib/auth-flow";
import { rememberLogin, type LoginWay } from "@/lib/last-login";
import { AuthError, authLink, authTitle, EmailField, isEmail, NameField, OrDivider, primaryButton, secondaryButton } from "./authUi";
import { EmailCodeStep } from "./EmailCodeStep";
import { GroupButton, SsoButtons } from "./SsoButtons";

/** One column of a form in the middle of the page (the steps after the first). */
const column = "page-form flex w-full flex-col gap-5";

/**
 * Register in as few screens as each way allows: why to, then LINE or Google (one tap), face or fingerprint (a name first,
 * which the scan needs) or email (the mailed number makes the account). The name and the size of the text are asked on the
 * next page, /welcome, once the account is there.
 */
export function RegisterFlow({ next, loginHref, providers, photoUrl }: { next?: string; loginHref: string; providers: readonly SsoProvider[]; photoUrl: string | null }) {
  const { t, i18n } = useLingui();
  const router = useRouter();
  const locale = accountLocale(i18n.locale);
  const [step, setStep] = useState<"start" | "name" | "code">("start");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthFailure | null>(null);

  const profile = (): SignupProfile => ({ displayName: name.trim(), origin: null, originPlace: null, locale });
  const finish = (way: LoginWay) => {
    rememberLogin(way);
    router.replace(`/welcome?next=${encodeURIComponent(safeNextPath(next, "/"))}`);
    router.refresh();
  };
  const go = (to: typeof step) => {
    setError(null);
    setMissing(false);
    setStep(to);
    window.scrollTo(0, 0);
  };

  async function submitPasskey(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setMissing(!hasName(name));
    if (!hasName(name)) return;
    setBusy(true);
    setError(null);
    const result = await signUpWithPasskey(profile());
    if (result.ok) return finish("passkey");
    setError(result.code);
    setBusy(false);
  }

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setMissing(!isEmail(email));
    if (!isEmail(email)) return;
    setBusy(true);
    setError(null);
    const result = await requestEmailCode(email.trim(), locale);
    setBusy(false);
    if (result.ok) go("code");
    else setError(result.code);
  }

  if (step === "code") {
    return (
      <div className={column}>
        <h1 className={authTitle}>{t`認証コードの入力`}</h1>
        <EmailCodeStep
          email={email.trim()}
          locale={locale}
          submitLabel={t`登録する`}
          onBack={() => go("start")}
          onSubmit={async (code) => {
            const result = await verifyEmailCode(email.trim(), code, profile());
            if (result.ok) finish("email");
            return result;
          }}
        />
      </div>
    );
  }

  if (step === "name") {
    return (
      <form onSubmit={submitPasskey} className={column} noValidate>
        <h1 className={authTitle}>{t`顔・指紋で登録`}</h1>
        <NameField value={name} onChange={setName} missing={missing} autoFocus />
        <p className="text-base text-muted">{t`別のパスワード管理アプリに保存する場合は、次に表示される画面で選択してください。`}</p>
        <AuthError code={error} />
        <div className="flex flex-col gap-3">
          <button type="submit" disabled={busy} className={primaryButton}>
            <KeyIcon />
            {t`顔・指紋で登録`}
          </button>
          <button type="button" onClick={() => go("start")} className={secondaryButton}>
            {t`戻る`}
          </button>
        </div>
      </form>
    );
  }

  const reasons = [t`機種変更後もスタンプを引き継げます`, t`コンプリート証を発行できます`, t`登録前に集めたスタンプも移せます`];
  return (
    <div className="mx-auto flex w-full max-w-[62.5rem] flex-col gap-6 desk:grid desk:grid-cols-[minmax(0,1fr)_27.5rem] desk:items-start desk:gap-16">
      <div className="flex flex-col gap-5">
        <h1 className={`${authTitle} desk:text-4xl`}>{t`新規登録`}</h1>
        <ul className="flex flex-col gap-2.5">
          {reasons.map((reason) => (
            <li key={reason} className="flex gap-2.5 text-lg leading-7">
              <span aria-hidden="true" className="shrink-0 pt-0.5 text-accent">
                <TickIcon size={24} />
              </span>
              {reason}
            </li>
          ))}
        </ul>
        {photoUrl ? (
          <div className="relative hidden aspect-[3/2] overflow-hidden rounded-lg desk:block">
            <RoutePhoto src={photoUrl} alt="" />
          </div>
        ) : null}
      </div>
      <div className="mx-auto flex w-full max-w-xl flex-col gap-6 desk:rounded-lg desk:bg-surface desk:p-8">
        <SsoButtons providers={providers} returnTo={safeNextPath(next, "/")} signUp>
          <GroupButton icon={<KeyIcon />} label={t`顔・指紋で登録`} onClick={() => go("name")} />
        </SsoButtons>
        <OrDivider />
        <form onSubmit={sendCode} className="flex flex-col gap-4" noValidate>
          <EmailField value={email} onChange={setEmail} autoComplete="email" hint={t`6桁の認証コードをメールでお送りします。`} missing={missing} />
          <AuthError code={error} />
          <button type="submit" disabled={busy} className={primaryButton}>
            {t`認証コードを送信`}
          </button>
        </form>
        <p className="flex flex-wrap items-center gap-x-2 border-t border-line/60 pt-3 text-lg">
          {t`登録済みの方は`}
          <Link href={loginHref} className={authLink}>
            {t`ログイン`}
          </Link>
        </p>
      </div>
    </div>
  );
}
