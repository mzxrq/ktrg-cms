"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLingui } from "@lingui/react/macro";
import { AuthError, primaryButton, secondaryButton } from "@/components/auth/authUi";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { useReauth } from "@/components/auth/ReauthDialog";
import { api } from "@/lib/api";
import { removePassword, setPassword } from "@/lib/auth-client";
import type { AuthFailure } from "@/lib/auth-flow";
import { confirmDialog } from "@/components/ConfirmDialog";

/** The optional password on the login methods screen. Staff accounts cannot have one, so they do not see this. */
export function PasswordMethod({ hasEmail }: { hasEmail: boolean }) {
  const { t } = useLingui();
  const [state, setState] = useState<{ hasPassword: boolean; allowed: boolean } | null>(null);
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthFailure | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const { guard, dialog } = useReauth();

  useEffect(() => {
    let current = true;
    void api.auth.password
      .get()
      .then((res) => {
        if (current && res.data?.ok) setState({ hasPassword: res.data.hasPassword, allowed: res.data.allowed });
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, []);

  if (!state?.allowed) return null;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy || !typed) return;
    setBusy(true);
    setError(null);
    setDone(null);
    const res = await guard(() => setPassword(typed));
    setBusy(false);
    if (!res.ok) return setError(res.code === "cancelled" ? null : res.code);
    setState({ hasPassword: true, allowed: true });
    setEditing(false);
    setTyped("");
    setDone(t`パスワードを保存し、確認メールを送信しました。`);
  }

  async function remove() {
    if (busy || !(await confirmDialog({ title: t`パスワードを削除しますか？`, body: t`メールの認証コードやパスキーでは、引き続きログインできます。`, yes: t`削除` }))) return;
    setBusy(true);
    setError(null);
    setDone(null);
    const res = await guard(removePassword);
    setBusy(false);
    if (!res.ok) return setError(res.code === "cancelled" ? null : res.code);
    setState({ hasPassword: false, allowed: true });
    setDone(t`パスワードを削除しました。`);
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg bg-surface p-4">
      <h2 className="border-l-4 border-brand pl-3 font-serif text-xl font-bold text-accent">{t`パスワード`}</h2>
      {!hasEmail ? (
        <p className="text-lg">{t`パスワードを設定するには、忘れた際の再設定用として先にメールアドレスを登録してください。`}</p>
      ) : (
        <>
          <p className="text-lg">
            {state.hasPassword
              ? t`パスワードは設定済みです。忘れた場合はメールの認証コードでログインし、ここから再設定できます。`
              : t`パスワードの設定は任意です。設定しておくと、メールの認証コードを待たずにログインできます。`}
          </p>
          {done ? (
            <p role="status" className="text-lg font-bold">
              {done}
            </p>
          ) : null}
          <AuthError code={error} />
          {editing || !state.hasPassword ? (
            <form onSubmit={save} className="flex flex-col gap-4" noValidate>
              <PasswordInput label={t`新しいパスワード`} value={typed} onChange={setTyped} autoComplete="new-password" hint={t`8文字以上で入力してください（記号は不要です）。`} />
              <button type="submit" disabled={busy || !typed} className={primaryButton}>
                {t`パスワードを保存する`}
              </button>
              {editing ? (
                <button type="button" onClick={() => setEditing(false)} className={secondaryButton}>
                  {t`やめる`}
                </button>
              ) : null}
            </form>
          ) : (
            <div className="flex flex-col gap-3">
              <button type="button" onClick={() => setEditing(true)} className={secondaryButton}>
                {t`パスワードを変更`}
              </button>
              <button type="button" onClick={remove} disabled={busy} className={secondaryButton}>
                {t`パスワードを削除`}
              </button>
            </div>
          )}
        </>
      )}
      {dialog}
    </div>
  );
}
