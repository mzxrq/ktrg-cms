"use client";

import Link from "next/link";
import { useLingui } from "@lingui/react/macro";
import { CheckIcon, ChevronIcon } from "@/components/admin/admin-icons";
import { stampFromChoices, type RouteDraft } from "@/lib/admin/route-draft";
import { CourseBasicFields } from "./CourseBasicFields";
import { CourseMapEditor, RestoreOffer } from "./CourseMapEditor";
import { MultilingualField } from "./fields";
import { WaypointTypeFields } from "./WaypointTypeFields";
import type { useRouteDraft } from "./useRouteDraft";

export type SetupStep = 0 | 1 | 2;

/**
 * The new course's setup (stage 4, step 3): 名前, then 線, then 最初の経由地, on the one draft. Nothing is saved until the end:
 * the draft holds the line and the waypoint, and the one save creates the course with them as 下書き.
 */
export function NewCourseSetup({ d, step, setStep, wide, initial, locale, confirmRemoval, problemOf }: {
  d: ReturnType<typeof useRouteDraft>;
  step: SetupStep;
  setStep: (s: SetupStep) => void;
  /** Side by side (from 80rem); narrower, the map stands above the fields. */
  wide: boolean;
  initial: RouteDraft;
  locale: string;
  confirmRemoval: (key: string) => Promise<boolean>;
  problemOf: (kind: "route_name" | "route_municipalities" | "place_name", key?: string) => boolean;
}) {
  const { t } = useLingui();
  const { draft, dispatch, guarded, saving } = d;
  const steps = [t`名前`, t`ルート線`, t`最初の経由地`];
  const place = draft.places.find((p) => p.key === d.selectedKey) ?? draft.places[0] ?? null;
  const ghost = "tap-target rounded-full border border-line px-5 text-base font-bold hover:bg-surface disabled:opacity-40";

  return (
    <div className={`flex flex-col gap-3 xl:h-[calc(100dvh-3rem)] xl:min-h-[40rem]`} inert={saving} aria-busy={saving}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line pb-3">
        <Link href="/admin/routes" className="text-base text-muted underline underline-offset-4 hover:text-ink">
          {t`コース一覧`}
        </Link>
        <ChevronIcon size={16} />
        <h1 className="text-xl font-bold xl:text-2xl">{t`新規コース`}</h1>
        <ol aria-label={t`手順`} className="flex flex-wrap items-center gap-x-4 gap-y-1 xl:ml-auto">
          {steps.map((label, i) => (
            <li key={label} aria-current={i === step ? "step" : undefined} className={`flex items-center gap-2 text-base ${i === step ? "font-bold text-ink" : "text-muted"}`}>
              <span className={`inline-flex size-6 items-center justify-center rounded-full text-sm font-bold [&_svg]:size-5 ${i === step ? "bg-brand-strong text-on-brand-strong" : i < step ? "text-moss" : "border border-line"}`}>
                {i < step ? <CheckIcon /> : i + 1}
              </span>
              {label}
            </li>
          ))}
        </ol>
      </header>

      <RestoreOffer d={d} initial={initial} locale={locale} />

      {step === 0 ? (
        <div className="@container mx-auto flex min-h-0 w-full max-w-[35rem] flex-1 flex-col gap-5 overflow-y-auto pr-1">
          <CourseBasicFields draft={draft} dispatch={dispatch} invalidName={problemOf("route_name")} invalidMunicipalities={problemOf("route_municipalities")} />
        </div>
      ) : (
        // 線: the map alone (its own toolbar and GPX button are the line tools); 最初の経由地: its fields beside the map.
        <div className={`flex min-h-0 flex-1 flex-col gap-3 ${step === 2 ? "xl:grid xl:grid-cols-[27rem_minmax(0,1fr)] xl:gap-4" : ""}`}>
          <div className={`order-2 min-h-0 min-w-0 flex-col gap-5 overflow-y-auto pr-1 xl:order-none ${step === 2 ? "flex" : "hidden"}`}>
            {step === 2 && place ? (
              <>
                <MultilingualField id="setup-place-name" label={t`経由地名`} field="name" ja={place.nameJa} en={place.nameEn} translations={place.translations} onJa={(v) => guarded(place.key, { type: "place", key: place.key, patch: { nameJa: v } })} onEn={(v) => guarded(place.key, { type: "place", key: place.key, patch: { nameEn: v } })} onTranslations={(v) => guarded(place.key, { type: "place", key: place.key, patch: { translations: v } })} required invalid={problemOf("place_name", place.key)} />
                <WaypointTypeFields place={place} onChange={(patch) => guarded(place.key, { type: "place", key: place.key, patch })} stampFrom={stampFromChoices(draft.places, place.key)} />
              </>
            ) : null}
          </div>
          <div className={`relative order-1 min-h-0 min-w-0 overflow-y-auto xl:order-none ${wide ? "[--map-h:calc(100dvh-18.5rem)]" :"[--map-h:calc(50dvh-10rem)] [--map-min:9rem]"}`}>
            {/* onPinClick, as the workspace: the map's own floating list stays closed (the step's column shows the waypoint) and
                a waypoint chosen elsewhere brings the map to it. */}
            <CourseMapEditor d={d} confirmRemoval={confirmRemoval} lineCheck={false} compact={!wide} onPinClick={() => {}} />
          </div>
        </div>
      )}

      <div className="sticky bottom-0 z-30 -mx-4 flex flex-wrap items-center gap-3 border-t border-line bg-lift px-4 py-2.5 lg:-mx-8 lg:px-8">
        {step > 0 ? (
          <button type="button" onClick={() => setStep((step - 1) as SetupStep)} className={ghost}>
            {t`戻る`}
          </button>
        ) : null}
        <span className="mr-auto" />
        {step > 0 ? (
          <button type="button" onClick={() => (step === 1 ? setStep(2) : void d.save())} className={ghost}>
            {t`あとで設定する`}
          </button>
        ) : null}
        {step < 2 ? (
          <button type="button" disabled={step === 0 && draft.nameJa.trim() === ""} onClick={() => setStep((step + 1) as SetupStep)} className="tap-target rounded-full bg-create px-6 text-base font-bold text-on-create disabled:opacity-40">
            {t`次へ`}
          </button>
        ) : (
          <button type="button" disabled={saving} onClick={() => void d.save()} className="tap-target rounded-full bg-create px-6 text-base font-bold text-on-create disabled:opacity-40">
            {t`作成して編集を続ける`}
          </button>
        )}
      </div>
    </div>
  );
}
