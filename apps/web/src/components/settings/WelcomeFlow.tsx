"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLingui } from "@lingui/react/macro";
import { useAgeRangeNames, useFoundViaNames, useGenderNames } from "@/components/auth/AboutYou";
import { AuthError, authLink, authTitle, NameField, PlaceSelect, primaryButton, secondaryButton, SelectField } from "@/components/auth/authUi";
import { SizePicker, useShownPrefs } from "@/components/settings/PrefsForm";
import { TickIcon } from "@/components/icons";
import { api } from "@/lib/api";
import { apiFailure, type AuthResult } from "@/lib/auth-client";
import { ageRanges, foundVias, genderChoices, hasName, type AgeRange, type AuthFailure, type FoundVia, type Gender } from "@/lib/auth-flow";
import { originOfPlace } from "@/lib/origin-places";
import { persistPrefs } from "@/lib/prefs-client";
import type { Prefs } from "@/lib/prefs";

type Answers = { place: string; ageRange: AgeRange | ""; gender: Gender | ""; foundVia: FoundVia | "" };

/**
 * The first screens after registering: the name (as LINE or Google gave it, or empty) with the size of the text, then four
 * optional questions on one screen. The account exists already, so leaving here loses nothing; all of it can be changed
 * later in プロフィール and 表示設定. Someone without an account comes here from the home page for the size alone.
 */
export function WelcomeFlow({ initial, signedIn, next, askAbout, name }: { initial: Prefs; signedIn: boolean; next: string; /** False when the questions were already answered. */ askAbout: boolean; name: string | null }) {
  const { t } = useLingui();
  const router = useRouter();
  const [step, setStep] = useState<"name" | "survey">("name");
  const [prefs, setPrefs] = useState(initial);
  const [typedName, setTypedName] = useState(name ?? "");
  const [missing, setMissing] = useState(false);
  const [answers, setAnswers] = useState<Answers>({ place: "", ageRange: "", gender: "", foundVia: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthFailure | null>(null);
  const ageNames = useAgeRangeNames();
  const genderNames = useGenderNames();
  const foundViaNames = useFoundViaNames();
  useShownPrefs(prefs);

  const leave = () => {
    router.replace(next);
    router.refresh();
  };

  async function patch(body: Parameters<typeof api.me.patch>[0]): Promise<AuthResult> {
    try {
      const res = await api.me.patch(body);
      return res.error ? { ok: false, code: apiFailure(res.error) } : { ok: true };
    } catch {
      return { ok: false, code: "network" };
    }
  }

  async function saveName(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setMissing(signedIn && !hasName(typedName));
    if (signedIn && !hasName(typedName)) return;
    setBusy(true);
    setError(null);
    if (signedIn && typedName.trim() !== name) {
      const saved = await patch({ displayName: typedName.trim() });
      if (!saved.ok) {
        setError(saved.code);
        return setBusy(false);
      }
    }
    // The phone's copy is saved even when the account cannot be reached; it syncs later.
    await persistPrefs(prefs, signedIn);
    if (!askAbout) return leave();
    setBusy(false);
    setStep("survey");
    window.scrollTo(0, 0);
  }

  async function saveAnswers(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const { place, ageRange, gender, foundVia } = answers;
    // Only what was chosen is sent: an unanswered question stays unanswered.
    const body = { ...(place ? { origin: originOfPlace(place), originPlace: place } : {}), ...(ageRange ? { ageRange } : {}), ...(gender ? { gender } : {}), ...(foundVia ? { foundVia } : {}) };
    if (Object.keys(body).length > 0) {
      setBusy(true);
      setError(null);
      const saved = await patch(body);
      if (!saved.ok) {
        setError(saved.code);
        return setBusy(false);
      }
    }
    leave();
  }

  if (step === "survey") {
    const answer = <K extends keyof Answers>(key: K) => (value: string) => setAnswers({ ...answers, [key]: value as Answers[K] });
    return (
      <form onSubmit={saveAnswers} className="flex flex-col gap-6" noValidate>
        <h1 className={authTitle}>{t`アンケートのお願い`}</h1>
        <p className="text-lg leading-8">{t`回答は任意です。利用状況の把握のみに使用し、個人を特定できない形で集計します。`}</p>
        <div className="flex flex-col gap-5">
          <PlaceSelect value={answers.place} onChange={answer("place")} />
          <Choice label={t`年代`} keys={ageRanges} names={ageNames} value={answers.ageRange} onChange={answer("ageRange")} />
          <Choice label={t`性別`} keys={genderChoices} names={genderNames} value={answers.gender} onChange={answer("gender")} />
          <Choice label={t`ご利用のきっかけ`} keys={foundVias} names={foundViaNames} value={answers.foundVia} onChange={answer("foundVia")} />
        </div>
        <AuthError code={error} />
        <div className="flex flex-col gap-3">
          <button type="submit" disabled={busy} className={primaryButton}>
            {t`回答して始める`}
          </button>
          <button type="button" disabled={busy} onClick={leave} className={secondaryButton}>
            {t`回答せずに始める`}
          </button>
        </div>
        <Link href="/privacy" className={authLink}>
          {t`プライバシーポリシー`}
        </Link>
      </form>
    );
  }

  return (
    <form onSubmit={saveName} className="flex flex-col gap-7" noValidate>
      {signedIn && askAbout ? (
        <div className="flex flex-col gap-3.5">
          <span aria-hidden="true" className="grid size-15 place-items-center rounded-full bg-brand text-on-brand">
            <TickIcon size={36} />
          </span>
          <h1 className={authTitle}>{t`登録が完了しました`}</h1>
        </div>
      ) : (
        <h1 className={authTitle}>{t`表示設定`}</h1>
      )}
      {signedIn ? <NameField value={typedName} onChange={setTypedName} missing={missing} /> : null}
      <fieldset>
        <legend className="mb-3 text-lg font-bold">{t`文字とボタンの大きさ`}</legend>
        <SizePicker prefs={prefs} onChange={setPrefs} />
        <p className="mt-1 text-base text-muted">{t`「表示設定」でいつでも変更できます。`}</p>
      </fieldset>
      <AuthError code={error} />
      <button type="submit" disabled={busy} className={primaryButton}>
        {askAbout ? t`次へ` : t`保存する`}
      </button>
    </form>
  );
}

function Choice<K extends string>({ label, keys, names, value, onChange }: { label: string; keys: readonly K[]; names: Record<K, string>; value: string; onChange: (value: string) => void }) {
  return (
    <SelectField label={label} value={value} onChange={onChange}>
      {keys.map((key) => (
        <option key={key} value={key}>
          {names[key]}
        </option>
      ))}
    </SelectField>
  );
}
