"use client";

import type { ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";
import { NAME_MAX, type AuthFailure, type Origin } from "@/lib/auth-flow";
import { COUNTRY_REGIONS, countryOptions, originOfPlace, placeOfOrigin, PREFECTURE_REGIONS, regionName } from "@/lib/origin-places";
import { useErrorMessages } from "../useErrorMessages";
import { buttonStyle } from "@/components/button";

// Pieces shared by the login, register and profile screens. Big targets, few words, one action per step.

export const primaryButton =
  buttonStyle("action", "lg", "flex w-full");
export const secondaryButton =
  buttonStyle("secondary", "lg", "flex w-full");
export const inputClass =
  "tap-target w-full rounded-xl border-2 border-ink bg-paper px-4 text-xl text-ink placeholder:text-muted";
/** The large title of a sign-in screen. */
export const authTitle = "font-serif text-3xl font-bold leading-snug text-accent";
/** A quiet second choice under a form's main button, underlined like a link. */
export const textButton = "tap-target w-fit self-center text-lg font-bold underline underline-offset-4";
/** A link inside the sign-in screens. */
export const authLink = "tap-target inline-flex w-fit items-center text-lg font-bold text-accent underline underline-offset-4";

/** 「または」 between the email form and the group of other ways in. */
export function OrDivider() {
  const { t } = useLingui();
  return (
    <div className="flex items-center gap-3 text-base text-muted">
      <span aria-hidden="true" className="h-px flex-1 bg-line" />
      {t`または`}
      <span aria-hidden="true" className="h-px flex-1 bg-line" />
    </div>
  );
}

/** The visitor-facing sentence for each failure: the app-wide table (components/useErrorMessages.ts). */
export const useFailureMessages = useErrorMessages;

export function AuthError({ code }: { code: AuthFailure | null }) {
  const messages = useFailureMessages();
  if (!code) return null;
  return (
    <p role="alert" className="rounded-xl border-2 border-danger p-3 text-lg font-bold text-danger">
      {messages[code]}
    </p>
  );
}

export function useOriginNames(): Record<Origin, string> {
  const { t } = useLingui();
  return {
    osaka: t`大阪府`,
    wakayama: t`和歌山県`,
    nara: t`奈良県`,
    other_japan: t`日本`,
    overseas: t`海外`,
  };
}

/** An answer to "where do you come from": the plain one, and the prefecture or country when one was chosen. */
export type OriginAnswer = { origin: Origin | null; place: string | null };

function PrefectureOptions() {
  const { i18n } = useLingui();
  return PREFECTURE_REGIONS.map((region) => (
    <optgroup key={region.ja} label={regionName(region, i18n.locale)}>
      {region.prefectures.map((p) => (
        <option key={p.code} value={p.code}>
          {regionName(p, i18n.locale)}
        </option>
      ))}
    </optgroup>
  ));
}

function CountryOptions() {
  const { i18n } = useLingui();
  return COUNTRY_REGIONS.map((region) => (
    <optgroup key={region.ja} label={regionName(region, i18n.locale)}>
      {countryOptions(region.countries, i18n.locale).map((c) => (
        <option key={c.code} value={c.code}>
          {c.name}
        </option>
      ))}
    </optgroup>
  ));
}

/** One optional question as a native list: the phone opens its own large picker. */
export function SelectField({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  const { t } = useLingui();
  return (
    <label className="flex flex-col gap-2 text-lg font-bold">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClass} font-normal`}>
        <option value="">{t`選択してください`}</option>
        {children}
      </select>
    </label>
  );
}

/** Where someone lives as one list: the prefectures, then the countries. */
export function PlaceSelect({ value, onChange }: { value: string; onChange: (place: string) => void }) {
  const { t } = useLingui();
  return (
    <SelectField label={t`お住まい`} value={value} onChange={onChange}>
      <PrefectureOptions />
      <CountryOptions />
    </SelectField>
  );
}

export const isEmail = (email: string) => /^\S+@\S+$/.test(email.trim());

/** The email box of the login and register pages, with what is missing said under it once the button was pressed. */
export function EmailField({ value, onChange, autoComplete, hint, missing }: { value: string; onChange: (value: string) => void; autoComplete: string; hint?: string; missing: boolean }) {
  const { t } = useLingui();
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-2 text-lg font-bold">
        {t`メールアドレス`}
        <input
          type="email"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          inputMode="email"
          maxLength={254}
          aria-invalid={missing}
          aria-describedby="email-note"
          className={inputClass}
        />
      </label>
      <p id="email-note" role={missing ? "alert" : undefined} className={missing ? "text-lg font-bold text-danger" : "text-base text-muted empty:hidden"}>
        {missing ? t`メールアドレスを入力してください。` : hint}
      </p>
    </div>
  );
}

/** The name box: before the face or fingerprint scan, and on the first page after registering. */
export function NameField({ value, onChange, missing, autoFocus = false }: { value: string; onChange: (value: string) => void; missing: boolean; autoFocus?: boolean }) {
  const { t } = useLingui();
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-2 text-lg font-bold">
        {t`お名前`}
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="nickname"
          autoFocus={autoFocus}
          maxLength={NAME_MAX}
          aria-invalid={missing}
          aria-describedby="name-note"
          className={inputClass}
        />
      </label>
      <p id="name-note" role={missing ? "alert" : undefined} className={missing ? "text-lg font-bold text-danger" : "text-base leading-7 text-muted"}>
        {missing ? t`お名前を入力してください。` : t`ニックネームでもかまいません。コメントを投稿すると公開されます。`}
      </p>
    </div>
  );
}

const OTHER_JAPAN = "other_japan";

/**
 * "Where do you come from": two big boxes, then the list that goes with the box. Answering is optional, and 「選びなおす」
 * clears it. Native lists with sections: on a phone they open the system's own large picker.
 */
export function OriginPicker({ value, onChange }: { value: OriginAnswer; onChange: (value: OriginAnswer) => void }) {
  const { t } = useLingui();
  const place = value.place ?? placeOfOrigin(value.origin);
  const side = value.origin === null ? null : value.origin === "overseas" ? "abroad" : "japan";
  const box = "tap-target flex min-h-28 w-full items-center justify-center rounded-lg border-2 border-line bg-paper p-4 text-center text-xl font-bold text-ink hover:bg-surface";

  if (side === null) {
    return (
      <fieldset className="flex flex-col gap-3">
        <legend className="text-lg font-bold">{t`どちらからお越しですか？`}</legend>
        <p className="-mt-1 text-base text-muted">{t`回答は任意です。`}</p>
        <button type="button" onClick={() => onChange({ origin: OTHER_JAPAN, place: null })} className={box}>
          {t`日本国内`}
        </button>
        <button type="button" onClick={() => onChange({ origin: "overseas", place: null })} className={box}>
          {t`海外`}
        </button>
      </fieldset>
    );
  }

  const pick = (code: string) => onChange(code ? { origin: originOfPlace(code), place: code } : { origin: side === "japan" ? OTHER_JAPAN : "overseas", place: null });
  return (
    <div className="flex flex-col gap-3">
      <label htmlFor="origin-place" className="text-lg font-bold">
        {side === "japan" ? t`都道府県を選択してください` : t`国を選択してください`}
      </label>
      <p className="-mt-2 text-base text-muted">{t`回答は任意です。`}</p>
      <select id="origin-place" value={place ?? ""} onChange={(e) => pick(e.target.value)} className={inputClass}>
        <option value="">{t`選択してください`}</option>
        {side === "japan" ? <PrefectureOptions /> : <CountryOptions />}
      </select>
      <button type="button" onClick={() => onChange({ origin: null, place: null })} className="tap-target w-fit text-base font-bold underline underline-offset-4">
        {t`選び直す`}
      </button>
    </div>
  );
}
