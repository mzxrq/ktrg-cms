"use client";

import { useEffect, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { AuthError, secondaryButton } from "@/components/auth/authUi";
import { useReauth } from "@/components/auth/ReauthDialog";
import { confirmDialog } from "@/components/ConfirmDialog";
import { api } from "@/lib/api";
import { endOtherSessions, endSession } from "@/lib/auth-client";
import type { AuthFailure } from "@/lib/auth-flow";
import { formatUpdated } from "@/lib/format";

type Device = { id: string; label: string | null; lastSeenAt: string; current: boolean };

/** The devices signed in to this account (GET /auth/sessions), this one first; any other can be signed out. */
export function DeviceList({ locale }: { locale: string }) {
  const { t } = useLingui();
  const { guard, dialog } = useReauth();
  // undefined while loading, null when it could not be read
  const [devices, setDevices] = useState<Device[] | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthFailure | null>(null);
  const [done, setDone] = useState(false);

  // The list, this device first; null when it could not be read.
  const fetchDevices = () =>
    api.auth.sessions
      .get()
      .then((res) => (res.data?.ok ? [...res.data.sessions].sort((a, b) => Number(b.current) - Number(a.current)) : null))
      .catch(() => null);
  const load = async () => setDevices(await fetchDevices());
  useEffect(() => {
    let current = true;
    void fetchDevices().then((list) => {
      if (current) setDevices(list);
    });
    return () => {
      current = false;
    };
  }, []);

  async function run(action: () => ReturnType<typeof endSession>) {
    setBusy(true);
    setError(null);
    setDone(false);
    const res = await guard(action);
    if (res.ok) {
      setDone(true);
      await load();
    } else if (res.code !== "cancelled") setError(res.code);
    setBusy(false);
  }

  async function signOut(id: string) {
    if (!(await confirmDialog({ title: t`選択した端末からログアウトしますか？`, yes: t`ログアウト` }))) return;
    await run(() => endSession(id));
  }

  if (devices === undefined) return <p className="text-lg text-muted">{t`読み込み中…`}</p>;
  if (devices === null) return <AuthError code="network" />;

  const others = devices.filter((d) => !d.current).length;
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {devices.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface p-4">
            <span className="flex flex-col gap-1">
              <span className="text-lg font-bold">
                {d.label}
                {d.current ? <span className="ml-2 first:ml-0 rounded-full bg-paper px-3 py-0.5 text-base font-bold text-moss">{t`この端末`}</span> : null}
              </span>
              <span className="text-base text-muted">{t`最終利用：${formatUpdated(locale, d.lastSeenAt)}`}</span>
            </span>
            {d.current ? null : (
              <button type="button" disabled={busy} onClick={() => void signOut(d.id)} className="tap-target rounded-xl border-2 border-danger px-4 text-lg font-bold text-danger hover:bg-paper">
                {t`ログアウト`}
              </button>
            )}
          </li>
        ))}
      </ul>
      {others > 1 ? (
        <button type="button" disabled={busy} onClick={() => void run(endOtherSessions)} className={secondaryButton}>
          {t`他のすべての端末からログアウト`}
        </button>
      ) : null}
      {done ? (
        <p role="status" className="text-lg font-bold text-moss">
          {t`ログアウトしました。`}
        </p>
      ) : null}
      <AuthError code={error} />
      {dialog}
    </div>
  );
}
