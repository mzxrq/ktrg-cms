"use client";

import { useState, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";
import { BlockEditorLoader } from "./BlockEditorLoader";
import { ADDED_LOCALES, LOCALE_NAMES, MAX_LANGUAGES, moveLanguage, nextLanguage, startLanguages, withTranslation, type AddedLocale, type Translations } from "@/lib/admin/content-locales";
import { PlusIcon } from "@/components/admin/admin-icons";
import { InfoTip } from "./InfoTip";

// The small pieces every admin form is made of. Big controls, a visible label, and a hint line when it helps.

/**
 * A tab in the admin: the same look as the visitor's prefecture tabs (the icon and the name, a bar under the chosen one; no
 * pills, no borders). A row of them never squeezes: put it in `adminTabRow`, which scrolls sideways when it is too long.
 */
export const adminTab = (selected: boolean) =>
  `tap-target inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap border-b-4 px-1 text-lg ${selected ? "border-brand font-bold text-ink" : "border-transparent text-muted hover:text-ink"}`;
export const adminTabRow = "flex flex-nowrap gap-5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

// Admin controls: a thin line-coloured border (ink is kept for filled primary buttons and the selected tab), and the same pill
// shape as the buttons; a text area, which grows tall, has a softer corner instead.
const inputShell = "tap-target w-full border border-line bg-paper px-4 text-lg text-ink disabled:opacity-60";
export const inputClass = `${inputShell} rounded-full`;
const textAreaClass = `${inputShell} rounded-2xl`;

export function Field({ label, hint, children, htmlFor, required = false, status }: { label: string; hint?: ReactNode; children: ReactNode; htmlFor?: string; required?: boolean; /** A short state beside the label ("not chosen yet"). */ status?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <InfoTip
        hint={hint}
        label={
          <label htmlFor={htmlFor} className="text-base font-bold">
            {label}
            {required ? <RequiredMark /> : null}
            {status ? <span className="ml-3 text-base font-normal text-muted">{status}</span> : null}
          </label>
        }
      />
      {children}
    </div>
  );
}

export function TextInput({ id, value, onChange, lang, maxLength, placeholder, invalid, ariaLabel }: { id: string; value: string; onChange: (v: string) => void; lang?: string; maxLength?: number; placeholder?: string; invalid?: boolean; ariaLabel?: string }) {
  return (
    <input
      id={id}
      type="text"
      lang={lang}
      value={value}
      maxLength={maxLength}
      placeholder={placeholder}
      aria-invalid={invalid || undefined}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      className={`${inputClass} ${invalid ? "border-danger" : ""}`}
    />
  );
}

export function TextArea({ id, value, onChange, lang, rows = 6, maxLength = 20000, ariaLabel, placeholder }: { id: string; value: string; onChange: (v: string) => void; lang?: string; placeholder?: string; rows?: number; maxLength?: number; ariaLabel?: string }) {
  return <textarea id={id} lang={lang} rows={rows} maxLength={maxLength} value={value} aria-label={ariaLabel} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={`${textAreaClass} py-3 leading-7`} />;
}

/**
 * A text in several languages. Japanese is the language of the site and comes first; "＋ 言語を追加" beside it adds
 * a row below with a language picker (English, Deutsch, Français, ไทย, Español), up to MAX_LANGUAGES boxes in all.
 * English is stored in its own fields (`en` / `onEn`), the others in the item's `translations` map under `field`.
 * Removing a row clears its text. Visitors see Japanese where English is empty; the other languages are not shown
 * to visitors yet.
 */
export function MultilingualField({
  id,
  label,
  field,
  ja,
  en,
  translations,
  onJa,
  onEn,
  onTranslations,
  long,
  notes = false,
  required = false,
  invalid = false,
}: {
  id: string;
  label: string;
  /** The field's name in `translations` ("name", "description", ...). */
  field: string;
  ja: string;
  en: string;
  translations: Translations | undefined;
  onJa: (v: string) => void;
  onEn: (v: string) => void;
  onTranslations: (next: Translations) => void;
  /** A long text, by how the page draws it: all the blocks, a short editor (RichText), or a plain box (shown as typed). */
  long?: "blocks" | "short" | "plain";
  /** Offer footnotes in the block editor. */
  notes?: boolean;
  required?: boolean;
  invalid?: boolean;
}) {
  const { t } = useLingui();
  const [shown, setShown] = useState<AddedLocale[]>(() => startLanguages(en, translations, field));
  const [tab, setTab] = useState<"ja" | AddedLocale>("ja");
  const next = nextLanguage(shown);
  const valueOf = (l: AddedLocale) => (l === "en" ? en : (translations?.[l]?.[field] ?? ""));

  // Moving text from one language to another (or clearing it): the parent gets one update per place that changed.
  function move(from: AddedLocale, to: AddedLocale | null) {
    const before = { en, translations: translations ?? {} };
    const after = moveLanguage(before, field, from, to);
    if (after.en !== before.en) onEn(after.en);
    if (after.translations !== before.translations) onTranslations(after.translations);
  }
  const box = (boxId: string, lang: string, value: string, onChange: (v: string) => void, ariaLabel?: string) =>
    long === "blocks" || long === "short" ? (
      <BlockEditorLoader id={boxId} lang={lang} label={ariaLabel ?? label} value={value} onChange={onChange} notes={notes || long === "short"} short={long === "short"} cards={long === "blocks"} />
    ) : long === "plain" ? (
      <TextArea id={boxId} lang={lang} value={value} onChange={onChange} ariaLabel={ariaLabel} />
    ) : (
      <TextInput id={boxId} lang={lang} value={value} onChange={onChange} maxLength={200} invalid={lang === "ja" && invalid} ariaLabel={ariaLabel} />
    );
  const boxFor = (l: AddedLocale) => box(`${id}-${l}`, l, valueOf(l), (v) => (l === "en" ? onEn(v) : onTranslations(withTranslation(translations, l, field, v))), `${label}（${LOCALE_NAMES[l]}）`);
  const picker = (l: AddedLocale) => (
    <select
      aria-label={t`${label}の言語`}
      value={l}
      onChange={(e) => {
        const to = e.target.value as AddedLocale;
        move(l, to);
        setShown(shown.map((x) => (x === l ? to : x)));
        setTab(to);
      }}
      className={`${inputClass} basis-full sm:w-40 sm:basis-auto`}
    >
      {ADDED_LOCALES.filter((o) => o === l || !shown.includes(o)).map((o) => (
        <option key={o} value={o}>
          {LOCALE_NAMES[o]}
        </option>
      ))}
    </select>
  );
  const remove = (l: AddedLocale) => (
    <button
      type="button"
      onClick={() => {
        move(l, null);
        setShown(shown.filter((x) => x !== l));
        setTab("ja");
      }}
      aria-label={t`${LOCALE_NAMES[l]}を削除`}
      className="tap-target shrink-0 rounded-full border border-line px-4 text-base font-bold"
    >
      {t`削除`}
    </button>
  );
  const add = (
    <button
      type="button"
      disabled={next === null}
      onClick={() => {
        if (!next) return;
        setShown([...shown, next]);
        setTab(next);
      }}
      className="tap-target shrink-0 rounded-full border border-line px-4 text-base font-bold disabled:opacity-50"
    >
      <span className="inline-flex items-center gap-1">
        <PlusIcon size={20} />
        {t`言語を追加`}
      </span>
    </button>
  );
  const title = (
    <legend className="text-base font-bold">
      {label}
      {required ? <RequiredMark /> : null}
    </legend>
  );
  const note = (
    <p className="text-sm text-muted">
      {shown.includes("en") ? null : `${t`英語は未入力です（日本語を表示します）`} `}
      {t`言語は最大${MAX_LANGUAGES}言語まで追加できます（日本語を含む）。現在、日本語と英語以外は利用者には表示されません。`}
    </p>
  );

  // A long text: one box at a time, a tab for each language. The dot marks a language with nothing written yet.
  if (long) {
    const open = tab !== "ja" && shown.includes(tab) ? tab : "ja";
    return (
      <fieldset className="flex flex-col gap-3">
        {title}
        <div role="group" aria-label={label} className="mt-2 flex flex-wrap items-center gap-2">
          {(["ja", ...shown] as const).map((l) => {
            const empty = (l === "ja" ? ja : valueOf(l)).trim() === "";
            return (
              <button
                key={l}
                type="button"
                aria-pressed={l === open}
                aria-label={empty ? `${LOCALE_NAMES[l]}（${t`未入力`}）` : undefined}
                onClick={() => setTab(l)}
                className={`tap-target inline-flex items-center gap-2 rounded-full border-2 px-4 text-base font-bold ${l === open ? "border-ink bg-ink text-paper" : "border-line"}`}
              >
                {LOCALE_NAMES[l]}
                {empty ? <span aria-hidden="true" className="size-2.5 rounded-full bg-caution" /> : null}
              </button>
            );
          })}
          {add}
        </div>
        {open === "ja" ? null : (
          <div className="flex flex-wrap items-center gap-2">
            {picker(open)}
            {remove(open)}
          </div>
        )}
        {/* key: each language is its own box, so one editor never shows another's text or undo. */}
        <div key={open} className="min-w-0">
          {open === "ja" ? box(`${id}-ja`, "ja", ja, onJa) : boxFor(open)}
        </div>
        {note}
      </fieldset>
    );
  }

  return (
    <fieldset className="flex flex-col gap-3">
      {title}
      <div className="mt-2 flex flex-wrap items-start gap-2 sm:flex-nowrap">
        {/* Japanese is always there, so it is a fixed label in the place the other rows have their picker. */}
        <label htmlFor={`${id}-ja`} className={`${inputClass} flex basis-full items-center sm:w-40 sm:basis-auto`}>
          {LOCALE_NAMES.ja}
        </label>
        <div className="min-w-0 flex-1 basis-full sm:basis-auto">{box(`${id}-ja`, "ja", ja, onJa)}</div>
        {add}
      </div>
      {shown.map((l) => (
        <div key={l} className="flex flex-wrap items-start gap-2 sm:flex-nowrap">
          {picker(l)}
          <div className="min-w-0 flex-1 basis-full sm:basis-auto">{boxFor(l)}</div>
          {remove(l)}
        </div>
      ))}
      {note}
    </fieldset>
  );
}

/**
 * A number box that lets you clear it and type decimals. While you are typing it keeps your text; when you leave it
 * shows the number it understood.
 */
export function NumberInput({
  id,
  value,
  onChange,
  min,
  max,
  step,
  suffix,
  integer = false,
  wide = false,
  ariaLabel,
  readOnly = false,
}: {
  id: string;
  value: number | null;
  onChange: (v: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  integer?: boolean;
  /** Room for a coordinate with six decimals. */
  wide?: boolean;
  /** For a box with no visible label of its own (a table cell). */
  ariaLabel?: string;
  /** Shown but not typed into (a number made automatically); it can still be focused and read. */
  readOnly?: boolean;
}) {
  const [typing, setTyping] = useState<string | null>(null);
  const shown = typing ?? (value === null ? "" : String(value));
  return (
    <div className="flex items-center gap-2">
      <input
        id={id}
        type="number"
        inputMode={integer ? "numeric" : "decimal"}
        aria-label={ariaLabel}
        min={min}
        max={max}
        step={step ?? (integer ? 1 : "any")}
        value={shown}
        readOnly={readOnly}
        onFocus={() => setTyping(value === null ? "" : String(value))}
        onBlur={() => setTyping(null)}
        onChange={(e) => {
          setTyping(e.target.value);
          const n = e.target.value === "" ? null : Number(e.target.value);
          if (n === null || Number.isFinite(n)) onChange(n === null ? null : integer ? Math.round(n) : n);
        }}
        className={`${inputClass} ${wide ? "max-w-56" : "max-w-40"} ${readOnly ? "cursor-default border-dashed bg-surface text-muted" : ""}`}
      />
      {suffix ? <span className="text-lg">{suffix}</span> : null}
    </div>
  );
}

/** 必須 beside a label: the one mark for every field the admin must fill (to save, or to publish). */
export function RequiredMark() {
  const { t } = useLingui();
  return <span className="ml-2 rounded-full bg-surface px-2 py-0.5 text-sm font-bold text-accent">{t`必須`}</span>;
}

export function Check({ id, checked, onChange, children, disabled, required = false }: { id: string; checked: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean; required?: boolean }) {
  return (
    <label htmlFor={id} className="tap-target flex items-center gap-3 text-lg">
      <input id={id} type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="size-6 shrink-0 accent-[var(--color-brand)]" />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {children}
        {required ? <RequiredMark /> : null}
      </span>
    </label>
  );
}

export function Section({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="flex flex-col gap-4 rounded-2xl bg-surface p-4 sm:p-5">
      <h2 className="text-xl font-bold text-ink">{title}</h2>
      {children}
    </section>
  );
}
