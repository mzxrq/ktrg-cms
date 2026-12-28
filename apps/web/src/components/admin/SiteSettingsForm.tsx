"use client";

import { versionFrom, withVersion } from "@/lib/admin/setting-version";
import { useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { useUnsavedGuard } from "./useUnsavedGuard";
import { AdminSaveBar } from "./AdminSaveBar";
import { useErrorMessages } from "@/components/useErrorMessages";
import { errorKeyFromApi, isServerCode } from "@/lib/api-error";
import { baseLayers, defaultMapSettings, terrainLayers, type BaseLayer, type MapSettings, type TerrainLayer } from "@/lib/map-settings";
import type { Entry } from "@/lib/gsi-large-style";
import { LargeStyleUpload } from "./LargeStyleUpload";
import { MapStylePreview } from "./MapStylePreview";
import { confirmDialog } from "@/components/ConfirmDialog";
import { showToast } from "@/lib/admin/toast";
import { readJson } from "@/lib/read-json";


const choice = (on: boolean) =>
  `tap-target flex flex-col items-start gap-1 rounded-xl border-2 px-4 py-3 text-left ${on ? "border-ink bg-paper ring-2 ring-ink" : "border-line bg-paper hover:bg-surface"}`;

/**
 * 管理 > 地図の見た目. What is chosen here is what every visitor sees, at once: the screen says so at the top and asks
 * again before saving. The first setting is the look of the map (the base map, the terrain shading, and how calm the
 * colours are); the preview map follows the choices before anything is saved.
 */
export function SiteSettingsForm({ initial, version: readVersion }: { initial: MapSettings; version?: string | null }) {
  const { t } = useLingui();
  const messages = useErrorMessages();
  const [saved, setSaved] = useState(initial);
  const [s, setS] = useState(initial);
  const [version, setVersion] = useState(readVersion);
  const [busy, setBusy] = useState(false);
  // A file chosen for the large-text map but not applied yet; the preview shows it.
  const [draft, setDraft] = useState<Entry[] | null>(null);
  const dirty = JSON.stringify(s) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);
  const set = (patch: Partial<MapSettings>) => {
    showToast(null);
    setS((cur) => ({ ...cur, ...patch }));
  };

  const baseNames: Record<BaseLayer, { name: string; hint: string }> = {
    std: { name: t`標準`, hint: t`道路・建物・記号まで描かれた、最も詳しい地図です。` },
    pale: { name: t`淡色`, hint: t`淡い配色で、道路と地名が見やすい地図です。` },
    blank: { name: t`白地図`, hint: t`海岸線と境界線のみの、最もシンプルな地図です。` },
    photo: { name: t`写真`, hint: t`航空写真の地図です。` },
    large: { name: t`大きい文字`, hint: t`地名や記号を大きく表示する地図です。色の濃さとコントラストは調整できません。電波が届かない場所では、地名が表示されないことがあります。` },
    // No hint yet (2026-12-01, user).
    paleShade: { name: t`淡色地図+陰影`, hint: "" },
  };
  const terrainNames: Record<TerrainLayer, string> = { hillshade: t`陰影（やわらかい影）`, relief: t`色別標高図（緑〜茶）` };

  async function save() {
    if (!(await confirmDialog({ title: t`サイトに反映しますか？`, body: t`この設定は本番サイトに即時反映され、すべての利用者の地図スタイルが変更されます。保存しますか？`, yes: t`保存する` }))) return;
    setBusy(true);
    showToast(null);
    try {
      const res = await fetch(withVersion("/api/v1/admin/settings/map-style", version), {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        // Every field, never a list typed out here: a hand list once left the hillshade colours unsaved (2026-12-02).
        body: JSON.stringify(s),
      });
      const json = await readJson<{ ok?: unknown; error?: unknown }>(res);
      if (res.ok && json?.ok === true) {
        setSaved(s);
        setVersion(versionFrom(json));
        showToast({ kind: "ok", text: t`保存しました。サイトの地図に反映されています。` });
      } else {
        showToast({ kind: "error", text: messages[json?.ok === false && isServerCode(json.error) ? json.error : errorKeyFromApi(res.status, json)] });
      }
    } catch {
      showToast({ kind: "error", text: messages.network });
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <p role="note" className="rounded-2xl border-2 border-caution bg-paper p-4 text-lg font-bold leading-snug">
        {t`本番サイト全体の設定です。保存するとすべての利用者の画面に即時反映されます。内容をよく確認してから保存してください。`}
      </p>

      {/* On a desk the choices scroll on the left while the preview and Save stay in view on the right, so each change is
          seen at once (2026-12-01, user: the preview at the bottom made the map hard to tune). A phone keeps one column. */}
      <section aria-labelledby="map-style" className="flex flex-col gap-5 rounded-3xl bg-surface p-5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-5">
        <h2 id="map-style" className="text-2xl font-bold">
          {t`地図の見た目`}
        </h2>
        <p className="text-lg">{t`利用者向けの地図（マップ画面・コース詳細ページ）の表示スタイルです。管理画面の編集用マップは視認性のため常に「標準」で表示されます。`}</p>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-lg font-bold">{t`ベースの地図`}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {baseLayers.map((v) => (
              <button key={v} type="button" aria-pressed={s.base === v} onClick={() => set({ base: v })} className={choice(s.base === v)}>
                <span className="text-xl font-bold">{baseNames[v].name}</span>
                {baseNames[v].hint ? <span className="text-base text-muted">{baseNames[v].hint}</span> : null}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-lg font-bold">{t`「地形」ボタンで重ねる表示`}</legend>
          <div className="flex flex-wrap gap-2">
            {terrainLayers.map((v) => (
              <button key={v} type="button" aria-pressed={s.terrain === v} onClick={() => set({ terrain: v })} className={`${choice(s.terrain === v)} py-2`}>
                <span className="text-lg font-bold">{terrainNames[v]}</span>
              </button>
            ))}
          </div>
          <Slider label={t`地形の濃さ`} value={s.terrainOpacity} min={0.2} max={0.8} step={0.05} shown={`${Math.round(s.terrainOpacity * 100)}%`} onChange={(v) => set({ terrainOpacity: v })} />
        </fieldset>

        {/* The hillshade's look, wherever it is drawn: the terrain button's 陰影, and 淡色地図+陰影 always (2026-12-01, user). */}
        {s.terrain === "hillshade" || s.base === "paleShade" ? (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-lg font-bold">{t`陰影の色`}</legend>
            <ColourField label={t`影の色`} value={s.shadeShadow} onChange={(v) => set({ shadeShadow: v })} />
            <ColourField label={t`明るい面の色`} value={s.shadeHighlight} onChange={(v) => set({ shadeHighlight: v })} />
            <ColourField label={t`陰影起伏図の急斜面の色`} value={s.shadeAccent} onChange={(v) => set({ shadeAccent: v })} />
            <Slider label={t`光の向き`} value={s.shadeDirection} min={0} max={359} step={1} shown={`${s.shadeDirection}°`} onChange={(v) => set({ shadeDirection: v })} />
          </fieldset>
        ) : null}

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-lg font-bold">{t`地図を見やすくする`}</legend>
          <Slider label={t`色の濃さ`} value={s.saturation} min={-1} max={0.5} step={0.05} shown={`${Math.round((1 + s.saturation) * 100)}%`} onChange={(v) => set({ saturation: v })} />
          <Slider label={t`コントラスト`} value={s.contrast} min={-0.5} max={0.5} step={0.05} shown={s.contrast === 0 ? t`標準` : `${s.contrast > 0 ? "+" : ""}${Math.round(s.contrast * 100)}`} onChange={(v) => set({ contrast: v })} />
          <p className="text-base text-muted">{t`色を薄くすると、ルート線やピンが見やすくなります。濃さ100%、コントラスト「標準」で、国土地理院の元の地図と同じ表示になります。`}</p>
        </fieldset>

        {s.base === "large" ? (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-lg font-bold">{t`「大きい文字」の大きさ`}</legend>
            <Slider label={t`地名の大きさ`} value={s.labelScale} min={0.8} max={2} step={0.1} shown={`${Math.round(s.labelScale * 100)}%`} onChange={(v) => set({ labelScale: v })} />
            <Slider label={t`記号の大きさ`} value={s.iconScale} min={0.8} max={2} step={0.1} shown={`${Math.round(s.iconScale * 100)}%`} onChange={(v) => set({ iconScale: v })} />
            <Slider label={t`線の太さ`} value={s.lineScale} min={0.8} max={2} step={0.1} shown={`${Math.round(s.lineScale * 100)}%`} onChange={(v) => set({ lineScale: v })} />
            <p className="text-base text-muted">{t`100%が標準の調整サイズです。大きくしすぎると文字が重なって読みにくくなるため、下のプレビューで確認してください。`}</p>
          </fieldset>
        ) : null}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-lg font-bold">{t`立体の地図（3D）`}</legend>
          <label className="tap-target inline-flex w-fit items-center gap-3 text-lg">
            <input type="checkbox" className="size-6 accent-[var(--color-brand)]" checked={s.terrain3d} onChange={(e) => set({ terrain3d: e.target.checked })} />
            {t`「地図」ページで地形を立体表示する`}
          </label>
          <p className="text-base text-muted">{t`国土地理院の標高タイルを使用して、地図を傾けた際に地形を立体表示します。読み込むタイル数が増えるため、電波の弱い山間部では表示に時間がかかる場合があります（下のプレビューでは平面表示となるため、「地図」ページで確認してください）。`}</p>
        </fieldset>

        {s.base === "large" ? <LargeStyleUpload draft={draft} onDraft={setDraft} /> : null}
        </div>

        <div className="flex flex-col gap-3 lg:sticky lg:top-4">
        <MapStylePreview settings={s} entries={draft} />

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy} onClick={() => set(defaultMapSettings)} className="tap-target rounded-full border border-line px-6 text-lg font-bold disabled:opacity-50">
            {t`初期値に戻す`}
          </button>
        </div>
        </div>
      </section>
      <AdminSaveBar dirty={dirty} canSave busy={busy} onSave={() => void save()} onDiscard={() => setS(saved)} />
    </div>
  );
}

/** A colour, chosen with the browser's colour picker; the #rrggbb code beside it. */
function ColourField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-wrap items-center gap-3 text-lg">
      <span className="w-40 font-bold">{label}</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="tap-target h-12 w-20 cursor-pointer rounded-xl border border-line bg-paper p-1" />
      <span className="tabular-nums">{value}</span>
    </label>
  );
}

function Slider({ label, value, min, max, step, shown, onChange }: { label: string; value: number; min: number; max: number; step: number; shown: string; onChange: (v: number) => void }) {
  return (
    <label className="flex flex-wrap items-center gap-3 text-lg">
      <span className="w-40 font-bold">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-10 min-w-48 flex-1" />
      <span className="w-20 tabular-nums">{shown}</span>
    </label>
  );
}
