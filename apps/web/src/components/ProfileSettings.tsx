"use client";

import { SsoReturnError } from "@/components/auth/SsoReturnError";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";
import { AgeRangePicker, FoundViaPicker, GenderPicker, useAgeRangeNames, useFoundViaNames, useGenderNames } from "@/components/auth/AboutYou";
import { AuthError, inputClass, OriginPicker, primaryButton, secondaryButton, useOriginNames } from "@/components/auth/authUi";
import { useReauth } from "@/components/auth/ReauthDialog";
import { ChevronIcon } from "@/components/icons";
import { DataDownload } from "@/components/DataDownload";
import { PrivacyNote } from "@/components/PrivacyNote";
import { api } from "@/lib/api";
import { requestAccountDeletion } from "@/lib/auth-client";
import { placeName } from "@/lib/origin-places";
import { failureFromApi, hasName, NAME_MAX, type AgeRange, type AuthFailure, type FoundVia, type Gender, type Origin } from "@/lib/auth-flow";
import { formatUpdated } from "@/lib/format";

type Field = "displayName" | "origin" | "ageRange" | "gender" | "foundVia";

const dangerButton = "tap-target flex min-h-12 w-full items-center justify-center rounded-full bg-danger px-6 text-xl font-bold text-paper disabled:opacity-60";
const list = "mx-4 divide-y divide-line/30 overflow-hidden rounded-lg bg-surface";
const row = "tap-target flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[color-mix(in_srgb,var(--color-muted)_14%,var(--color-surface))]";

/**
 * The profile page's settings, as a list like a phone's settings: each answer is a row, tapping it opens a small sheet,
 * and a choice is saved the moment it is made (PATCH /me), with a line saying so. Below: the ways to log in, and deleting
 * the account (asked about first, with a fresh login check).
 */
export function ProfileSettings({
  locale,
  deletionDueAt,
  deletionByAdmin,
  deletionAppeal,
  name,
  origin,
  originPlace,
  ageRange,
  gender,
  foundVia,
}: {
  locale: string;
  deletionDueAt: string | null;
  deletionByAdmin: boolean;
  deletionAppeal: string | null;
  name: string | null;
  origin: Origin | null;
  originPlace: string | null;
  ageRange: AgeRange | null;
  gender: Gender | null;
  foundVia: FoundVia | null;
}) {
  const { t } = useLingui();
  const router = useRouter();
  const originNames = useOriginNames();
  const ageNames = useAgeRangeNames();
  const genderNames = useGenderNames();
  const foundViaNames = useFoundViaNames();
  const { guard, dialog: reauthDialog } = useReauth();
  const sheet = useRef<HTMLDialogElement>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<Field | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [nameInput, setNameInput] = useState(name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthFailure | null>(null);
  const [saved, setSaved] = useState(false);
  const [appeal, setAppeal] = useState("");

  useEffect(() => {
    const el = sheet.current;
    if (!el) return;
    if (editing && !el.open) el.showModal();
    if (!editing && el.open) el.close();
  }, [editing]);
  useEffect(() => {
    const el = confirm.current;
    if (!el) return;
    if (confirming && !el.open) el.showModal();
    if (!confirming && el.open) el.close();
  }, [confirming]);

  // `close: false` keeps the sheet open: after a plain 日本 / 海外 (or 選びなおす) the next choice comes in the same sheet.
  async function save(change: Partial<Record<Field | "originPlace", string | null>>, close = true) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setSaved(false); // an earlier "saved" must not stand beside this save's error
    try {
      const res = await api.me.patch(change as never);
      if (res.error) {
        const status = typeof res.error.status === "number" ? res.error.status : 0;
        setError(status === 0 ? "network" : failureFromApi(status, res.error.value));
      } else {
        if (close) setEditing(null);
        setSaved(true);
        router.refresh();
      }
    } catch {
      setError("network");
    }
    setBusy(false);
  }

  async function requestDeletion() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setConfirming(false); // so the "confirm it is you" window is not stacked on this one
    const res = await guard(requestAccountDeletion);
    if (!res.ok) setError(res.code === "cancelled" ? null : res.code);
    else router.refresh();
    setBusy(false);
  }

  async function sendAppeal() {
    if (busy || appeal.trim() === "") return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.me.deletion.appeal.post({ message: appeal.trim() });
      // The server's own reason (no admin deletion to appeal, too many tries, ...), not a bare "failed".
      if (res.error) setError(failureFromApi(res.error.status, res.error.value));
      else {
        setAppeal("");
        router.refresh();
      }
    } catch {
      setError("network");
    }
    setBusy(false);
  }

  async function cancelDeletion() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.me.deletion.cancel.post();
      if (res.error) setError(failureFromApi(res.error.status, res.error.value)); // e.g. deletion_by_admin: only an appeal is possible
      else router.refresh();
    } catch {
      setError("network");
    }
    setBusy(false);
  }

  const unset = t`未設定`;
  const rows: { field: Field; label: string; value: string }[] = [
    { field: "displayName", label: t`お名前`, value: name ?? unset },
    { field: "origin", label: t`お住まい`, value: (originPlace && placeName(originPlace, locale)) || (origin ? originNames[origin] : unset) },
    { field: "ageRange", label: t`年代`, value: ageRange ? ageNames[ageRange] : unset },
    { field: "gender", label: t`性別`, value: gender ? genderNames[gender] : unset },
    { field: "foundVia", label: t`ご利用のきっかけ`, value: foundVia ? foundViaNames[foundVia] : unset },
  ];
  const due = deletionDueAt ? formatUpdated(locale, deletionDueAt) : "";

  // A choice in the sheet is saved at once; choosing the chosen one again clears it.
  const picker: Record<Exclude<Field, "displayName">, ReactNode> = {
    origin: <OriginPicker value={{ origin, place: originPlace }} onChange={(v) => save({ origin: v.origin, originPlace: v.place }, v.place !== null)} />,
    ageRange: <AgeRangePicker value={ageRange} onChange={(v) => save({ ageRange: v })} />,
    gender: <GenderPicker value={gender} onChange={(v) => save({ gender: v })} />,
    foundVia: <FoundViaPicker value={foundVia} onChange={(v) => save({ foundVia: v })} />,
  };

  return (
    <div className="flex flex-col gap-6">
      {deletionDueAt && deletionByAdmin ? (
        <section role="status" className="mx-4 flex flex-col gap-3 rounded-lg border-2 border-danger p-5">
          <p className="text-xl font-bold text-danger">{t`管理者によりアカウントの削除が予定されています`}</p>
          <p className="text-lg leading-8">{t`${due}（日本時間）に、アカウントおよびすべての記録が削除されます。異議がある場合は理由を送信してください。管理者が確認します。`}</p>
          {deletionAppeal ? <p className="whitespace-pre-line rounded-lg bg-surface p-4 text-lg leading-8">{deletionAppeal}</p> : null}
          {deletionAppeal ? <p className="text-lg font-bold">{t`異議を受け付けました。再送信すると内容が上書きされます。`}</p> : null}
          <label className="flex flex-col gap-2 text-lg font-bold">
            {t`異議の理由`}
            <textarea value={appeal} onChange={(e) => setAppeal(e.target.value)} rows={4} maxLength={1000} className="rounded-lg border-2 border-line bg-paper p-3 text-lg font-normal" />
          </label>
          <button type="button" disabled={busy || appeal.trim() === ""} onClick={sendAppeal} className={primaryButton}>
            {t`送信`}
          </button>
        </section>
      ) : deletionDueAt ? (
        <section role="status" className="mx-4 flex flex-col gap-3 rounded-lg border-2 border-danger p-5">
          <p className="text-xl font-bold text-danger">{t`アカウントの削除を予定しています`}</p>
          <p className="text-lg leading-8">{t`${due}（日本時間）に、アカウントおよびすべての記録が削除されます。それまでであれば取り消せます。`}</p>
          <button type="button" disabled={busy} onClick={cancelDeletion} className={primaryButton}>
            {t`削除を取り消す`}
          </button>
        </section>
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className="mx-4 border-l-4 border-brand pl-3 font-serif text-xl font-bold text-accent">{t`登録情報`}</h2>
        <ul className={list}>
          {rows.map((r) => (
            <li key={r.field}>
              <button
                type="button"
                onClick={() => {
                  setNameInput(name ?? "");
                  setError(null);
                  setSaved(false);
                  setEditing(r.field);
                }}
                className={row}
              >
                <span className="text-lg font-bold">{r.label}</span>
                <span className="flex min-w-0 items-center gap-2 text-lg text-muted">
                  <span className="truncate">{r.value}</span>
                  <ChevronIcon />
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p role="status" className="mx-4 text-lg font-bold text-moss">{saved ? t`保存しました。` : ""}</p>
        <div className="mx-4">
          <PrivacyNote />
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="mx-4 border-l-4 border-brand pl-3 font-serif text-xl font-bold text-accent">{t`ログイン`}</h2>
        <ul className={list}>
          <li>
            <Link href="/settings/passkeys" className={row}>
              <span className="text-lg font-bold">{t`ログイン方法`}</span>
              <ChevronIcon />
            </Link>
          </li>
          <li>
            <Link href="/settings/devices" className={row}>
              <span className="text-lg font-bold">{t`ログイン中の端末`}</span>
              <ChevronIcon />
            </Link>
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="mx-4 border-l-4 border-brand pl-3 font-serif text-xl font-bold text-accent">{t`データとアカウント`}</h2>
        <DataDownload />
        {/* A quiet row: what it does, and the three days to undo it, are said in the window it opens. */}
        {deletionDueAt ? null : (
          <button type="button" onClick={() => setConfirming(true)} className="tap-target mx-4 mt-2 w-fit text-lg font-bold text-danger underline underline-offset-4">
            {t`アカウントを削除する`}
          </button>
        )}
      </section>
      <AuthError code={error && !editing ? error : null} />
      <SsoReturnError />

      <dialog
        ref={sheet}
        aria-labelledby="profile-sheet-title"
        onClose={() => setEditing(null)}
        className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-lg bg-paper p-6 text-ink backdrop:bg-black/60"
      >
        {editing === "displayName" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (hasName(nameInput)) void save({ displayName: nameInput.trim() });
            }}
            className="flex flex-col gap-4"
            noValidate
          >
            <label className="flex flex-col gap-2 text-lg font-bold" id="profile-sheet-title">
              {t`お名前`}
              <input value={nameInput} onChange={(e) => setNameInput(e.target.value)} autoComplete="nickname" maxLength={NAME_MAX} className={inputClass} />
            </label>
            <AuthError code={error} />
            <button type="submit" disabled={busy || !hasName(nameInput)} className={primaryButton}>
              {t`保存`}
            </button>
          </form>
        ) : editing ? (
          <div className="flex flex-col gap-4" id="profile-sheet-title">
            {picker[editing]}
            {editing !== "origin" && { ageRange, gender, foundVia }[editing] ? <p className="text-base text-muted">{t`選択中の項目をもう一度押すと、未設定に戻ります。`}</p> : null}
            <AuthError code={error} />
          </div>
        ) : null}
        <button type="button" onClick={() => setEditing(null)} className={`${secondaryButton} mt-4`}>
          {t`閉じる`}
        </button>
      </dialog>

      <dialog
        ref={confirm}
        aria-labelledby="delete-title"
        onClose={() => setConfirming(false)}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg bg-paper p-6 text-ink backdrop:bg-black/60"
      >
        <h2 id="delete-title" className="text-2xl font-bold">
          {t`アカウントを削除しますか？`}
        </h2>
        <p className="mt-3 text-lg leading-8">{t`削除を申請すると、3日後にアカウントおよび獲得したスタンプなどの記録がすべて削除されます。`}</p>
        <p className="mt-2 text-lg leading-8">{t`3日以内であれば、ログインして取り消すことができます。3日を過ぎると元に戻せません。`}</p>
        <div className="mt-6 flex flex-col gap-3">
          <button type="button" disabled={busy} onClick={requestDeletion} className={dangerButton}>
            {t`削除を申請`}
          </button>
          <button type="button" disabled={busy} onClick={() => setConfirming(false)} className={secondaryButton}>
            {t`キャンセル`}
          </button>
        </div>
      </dialog>
      {reauthDialog}
    </div>
  );
}
