"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useUnsavedGuard } from "./useUnsavedGuard";
import { AdminSaveBar } from "./AdminSaveBar";
import { useLingui } from "@lingui/react/macro";
import { useErrorMessages } from "@/components/useErrorMessages";
import { api } from "@/lib/api";
import { outcome } from "@/lib/admin/admin-client";
import type { AdminRallyCourse, AdminRallyKind, AdminRallyPlace } from "@/lib/admin/types";
import type { Translations } from "@/lib/admin/content-locales";
import { MultilingualField, Section } from "./fields";
import { RallyMemberPicker } from "./RallyMemberPicker";

// A new rally: choose how it is made (places or courses; changeable later on its own page), name it, tick what is in it, save once.
// It is saved as a draft; it is published from its own page.
export function RallyCreate({
  places,
  courses,
  routeNames,
  locale,
}: {
  places: AdminRallyPlace[];
  courses: AdminRallyCourse[];
  routeNames: Record<string, string>;
  locale: string;
}) {
  const { t } = useLingui();
  const messages = useErrorMessages();
  const router = useRouter();
  const [kind, setKind] = useState<AdminRallyKind>("course");
  const [nameJa, setNameJa] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [translations, setTranslations] = useState<Translations>({});
  const [picked, setPicked] = useState<Record<AdminRallyKind, string[]>>({ places: [], course: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState(false);
  const dirty = !created && (nameJa !== "" || nameEn !== "" || Object.keys(translations).length > 0 || picked.places.length > 0 || picked.course.length > 0);
  useUnsavedGuard(dirty);

  async function save() {
    if (nameJa.trim() === "") return;
    setBusy(true);
    setError(null);
    const members = kind === "places" ? { spotIds: picked.places } : { routeIds: picked.course };
    const res = await outcome(api.admin.rallies.post({ kind, nameJa, nameEn: nameEn.trim() || null, translations, ...members }));
    setBusy(false);
    if (!res.ok) return setError(messages[res.key]);
    setCreated(true);
    router.push(`/admin/rallies/${res.data.rally.id}`);
  }

  const choice = (value: AdminRallyKind, title: string, text: string) => (
    <label className={`tap-target flex flex-1 cursor-pointer flex-col gap-1 rounded-2xl border-2 p-4 ${kind === value ? "border-brand bg-paper" : "border-line"}`}>
      <span className="flex items-center gap-3 text-xl font-bold">
        <input type="radio" name="rally-kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="size-6 accent-[var(--color-brand)]" />
        {title}
      </span>
      <span className="text-base text-muted">{text}</span>
    </label>
  );

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-3xl font-bold">{t`新しいラリー`}</h1>
      {error ? (
        <p role="alert" className="rounded-xl bg-surface p-4 text-lg font-bold text-danger">
          {error}
        </p>
      ) : null}

      <Section title={t`構成方法`}>
        <div className="flex flex-col gap-3 sm:flex-row">
          {choice("course", t`コースで構成`, t`選択したコースをすべて完歩すると達成になります（各コースはスタンプ対象の経由地をすべて獲得すると完了）。`)}
          {choice("places", t`経由地で構成`, t`選択した経由地のスタンプをすべて獲得すると達成になります（経塚ラリーなど）。`)}
        </div>
        <p className="text-base text-muted">{t`構成方法は作成後にラリー編集画面から変更できます。`}</p>
      </Section>

      <Section title={t`名前`}>
        <MultilingualField id="new-rally-name" label={t`ラリーの名前`} field="name" ja={nameJa} en={nameEn} translations={translations} onJa={setNameJa} onEn={setNameEn} onTranslations={setTranslations} required invalid={nameJa.trim() === ""} />
      </Section>

      <Section title={kind === "course" ? t`ラリーに入れるコース` : t`ラリーに入れる経由地`}>
        <RallyMemberPicker
          candidates={kind === "course" ? { kind: "course", items: courses } : { kind: "places", items: places }}
          selected={picked[kind]}
          onChange={(ids) => setPicked((p) => ({ ...p, [kind]: ids }))}
          routeNames={routeNames}
          locale={locale}
          disabled={busy}
        />
      </Section>

      <p className="text-base text-muted">{t`公開は、作ったあとのラリーの画面からできます。`}</p>
      <AdminSaveBar dirty={dirty} canSave={nameJa.trim() !== ""} busy={busy} onSave={() => void save()} saveLabel={t`下書きとして作成`} />
    </div>
  );
}
