"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { MotionSelect } from "@/components/MotionSelect";
import { persistPrefs } from "@/lib/prefs-client";
import { setSound, useSound } from "@/lib/stamp-feel";
import { textSizes, type Prefs, type TextSize } from "@/lib/prefs";
import { primaryButton } from "@/components/auth/authUi";

/** Shows the choices on the whole page straight away; the server writes them on the next page load. */
export function useShownPrefs(prefs: Prefs) {
  useEffect(() => {
    const { dataset } = document.documentElement;
    dataset.size = prefs.size;
    for (const key of ["contrast", "calm", "furigana"] as const) {
      if (prefs[key]) dataset[key] = "";
      else delete dataset[key];
    }
    if (prefs.fade && !prefs.calm) dataset.fade = "";
    else delete dataset.fade;
  }, [prefs]);
}

/** The four sizes as tiles: here and on the first screen after registering. Choosing one changes the whole page at once. */
export function SizePicker({ prefs, onChange }: { prefs: Prefs; onChange: (prefs: Prefs) => void }) {
  const { t } = useLingui();
  const sizes: Record<TextSize, { name: string; hint: string }> = {
    small: { name: t`小さい`, hint: t`文字のみ小さくなります。ボタンの大きさは標準のままです。` },
    standard: { name: t`標準`, hint: "" },
    large: { name: t`大きい`, hint: t`文字とボタンが少し大きくなります。` },
    xlarge: { name: t`特大`, hint: t`文字とボタンが最も大きくなります。` },
  };
  // The あ in each size tile, in pixels so the four keep their difference whatever size the page is showing now.
  const sample: Record<TextSize, number> = { small: 18, standard: 24, large: 30, xlarge: 36 };

  return (
    <div className="@container flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 @[22rem]:grid-cols-4 @[30rem]:gap-3">
        {textSizes.map((size) => {
          const on = prefs.size === size;
          return (
            <label
              key={size}
              className={`tap-target flex cursor-pointer flex-col items-center justify-end gap-1 rounded-xl border-2 px-1 pb-3 pt-4 text-center has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${
                on ? "border-brand bg-surface shadow-[inset_0_0_0_2px_var(--color-brand)]" : "border-line bg-paper"
              }`}
            >
              <input type="radio" name="size" value={size} checked={on} onChange={() => onChange({ ...prefs, size })} className="sr-only" />
              <span aria-hidden="true" className="font-serif font-bold leading-none" style={{ fontSize: sample[size] }}>
                {t`あ`}
              </span>
              <span className="text-base font-bold leading-tight @[30rem]:text-lg">{sizes[size].name}</span>
            </label>
          );
        })}
      </div>
      <p className="text-lg text-muted" aria-live="polite">
        {sizes[prefs.size].hint}
      </p>
    </div>
  );
}

/**
 * The accessibility and map choices of the settings page. Saved on this phone (a cookie) and, when signed in, on the account.
 */
export function PrefsForm({
  initial,
  signedIn,
}: {
  initial: Prefs;
  signedIn: boolean;
}) {
  const { t } = useLingui();
  const router = useRouter();
  const [prefs, setPrefs] = useState<Prefs>(initial);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const sound = useSound();

  useShownPrefs(prefs);

  async function save(value: Prefs): Promise<boolean> {
    setSaving(true);
    setMessage(null);
    const onAccount = await persistPrefs(value, signedIn);
    setSaving(false);
    if (!onAccount) setMessage(t`この端末に保存しました。`);
    return onAccount;
  }

  async function saveSettings() {
    const ok = await save(prefs);
    if (ok) setMessage(t`保存しました。`);
    router.refresh();
  }

  // One row of a list: the words on the left, the switch on the right.
  const switchRow = (key: "placesOnMap" | "furigana" | "contrast", title: string, hint: string) => (
    <label className="tap-target flex cursor-pointer items-center gap-4 px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold">{title}</span>
        <span className="mt-0.5 block text-base text-muted">{hint}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={prefs[key]}
        onChange={(e) => setPrefs({ ...prefs, [key]: e.target.checked })}
        className="shrink-0"
      />
    </label>
  );
  const list = "divide-y divide-line/40 overflow-hidden rounded-lg bg-surface";

  return (
    <div className="flex flex-col gap-8">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 border-l-4 border-brand pl-3 font-serif text-xl font-bold text-accent">{t`文字とボタンの大きさ`}</legend>
        <SizePicker prefs={prefs} onChange={setPrefs} />
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 border-l-4 border-brand pl-3 font-serif text-xl font-bold text-accent">{t`表示と操作`}</legend>
        <div className={list}>
          {switchRow("furigana", t`ふりがな表示`, "")}
          {switchRow("contrast", t`くっきり表示`, "")}
          <div className="tap-target flex items-center gap-4 px-4 py-3">
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-bold">{t`アニメーション`}</span>
            </span>
            <MotionSelect prefs={prefs} onChange={setPrefs} />
          </div>
          <label className="tap-target flex cursor-pointer items-center gap-4 px-4 py-3">
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-bold">{t`効果音`}</span>
              <span className="mt-0.5 block text-base text-muted">{t`スタンプ獲得時に効果音を鳴らします（この端末のみ有効）。`}</span>
            </span>
            <input type="checkbox" role="switch" checked={sound} onChange={(e) => setSound(e.target.checked)} className="shrink-0" />
          </label>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 border-l-4 border-brand pl-3 font-serif text-xl font-bold text-accent">{t`地図の表示`}</legend>
        <div className={list}>
        {switchRow(
          "placesOnMap",
          t`周辺施設を最初から表示`,
          "",
        )}
        </div>
      </fieldset>

      {message ? (
        <p role="status" className="rounded-lg bg-surface p-3 text-lg font-bold">
          {message}
        </p>
      ) : null}

      <button type="button" disabled={saving} onClick={saveSettings} className={primaryButton}>
        {t`保存する`}
      </button>
    </div>
  );
}
