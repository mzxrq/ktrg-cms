"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLingui } from "@lingui/react/macro";
import type { RouteArea } from "@/lib/map-screen";
import type { MapSettings } from "@/lib/map-settings";
import { CheckIcon, DownloadIcon } from "./icons";
import { deletePack, megabytes, packAge, PackError, packTileUrls, readPack, savePack, type PackFailure, type PackInfo } from "@/lib/offline-pack";
import { buttonStyle } from "@/components/button";

const noSubscribe = () => () => {};

// Keeps the map around a course on the phone, for walking where there is no signal (lib/offline-pack.ts; the worker
// serves the tiles). Only in the built site, where the worker runs. The visitor chooses; nothing is saved unasked.
// It is a button for the row of buttons under the course's numbers (beside the bookmark); pressing it opens the card with the
// explanation and the save, update and delete buttons. Put it inside a wrapping flex row: the card takes the full width below.
export function OfflinePack({ routeId, area, settings }: { routeId: string; area: RouteArea | null; settings: Pick<MapSettings, "base" | "terrain"> }) {
  const { t } = useLingui();
  const [pack, setPack] = useState<PackInfo | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  // Why the last save stopped: "full" (no space), "cancelled" (the visitor), anything else (signal).
  const [failed, setFailed] = useState<PackFailure | null>(null);
  const stopping = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(false);
  // The clock is read when a pack is loaded or saved, not while drawing, so the age text stays steady between renders.
  const [now, setNow] = useState(0);
  // False while the server draws the page, so the first browser render matches it.
  const supported = useSyncExternalStore(noSubscribe, () => process.env.NODE_ENV === "production" && "serviceWorker" in navigator && "caches" in window, () => false);

  useEffect(() => {
    if (supported) void readPack(routeId).then((p) => {
      setPack(p);
      setNow(Date.now());
    });
  }, [supported, routeId]);

  if (!supported || !area) return null;

  const save = async () => {
    setFailed(null);
    setProgress({ done: 0, total: 1 });
    const stop = new AbortController();
    stopping.current = stop;
    try {
      const urls = packTileUrls(area, settings);
      setPack(await savePack(routeId, urls, (done, total) => setProgress({ done, total }), Date.now(), stop.signal));
      setNow(Date.now());
      // Asks the browser to keep the map when space runs short. It may say no; nothing relies on it.
      void navigator.storage?.persist?.();
    } catch (e) {
      setFailed(e instanceof PackError ? e.reason : "incomplete");
    }
    stopping.current = null;
    setProgress(null);
  };

  const remove = async () => {
    await deletePack(routeId);
    setPack(null);
    setFailed(null);
  };

  const age = pack ? packAge(pack.savedAt, now) : null;
  const ageText = !age
    ? ""
    : age.unit === "minute"
      ? age.n < 1
        ? t`たった今`
        : t`${age.n}分前`
      : age.unit === "hour"
        ? t`${age.n}時間前`
        : t`${age.n}日前`
  const secondary = buttonStyle("secondary", "md", "inline-flex flex-1");
  const percent = progress ? Math.min(100, Math.round((progress.done / Math.max(1, progress.total)) * 100)) : 0;

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="offline-pack-card"
        aria-label={!progress ? t`オフライン保存` : t`オフライン保存 (${percent}%)`}
        title={t`オフライン保存`}
        onClick={() => setOpen(!open)}
        className="tap-target inline-flex items-center justify-center gap-1.5 rounded-full border border-ink bg-paper px-3 text-base font-bold text-ink hover:bg-surface aria-expanded:bg-surface print:hidden"
      >
        {pack && !progress ? <CheckIcon /> : <DownloadIcon />}
        {progress ? `${percent}%` : t`オフライン`}
      </button>
      {open ? (
    <section id="offline-pack-card" aria-labelledby="offline-pack" className="flex basis-full flex-col gap-3 rounded-lg bg-surface p-4 print:hidden">
      <h2 id="offline-pack" className="flex items-center gap-2 text-xl font-bold">
        <span aria-hidden="true" className="text-accent">
          <DownloadIcon />
        </span>
        {t`オフライン保存`}
      </h2>
      {progress ? (
        <div role="status" className="flex flex-col gap-2">
          <p className="text-lg font-bold">{t`地図を保存中… ${percent}%`}</p>
          <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-paper">
            <div className="h-full rounded-full bg-moss" style={{ width: `${percent}%` }} />
          </div>
          <button type="button" onClick={() => stopping.current?.abort()} className={buttonStyle("secondary", "md", "inline-flex w-full")}>
            {t`キャンセル`}
          </button>
        </div>
      ) : pack ? (
        <>
          <p className="flex items-center gap-2 text-lg font-bold text-moss">
            <CheckIcon />
            {t`保存済み`}
            <span className="text-base font-normal text-muted">{t`（${ageText}・${megabytes(pack.bytes)} MB）`}</span>
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={save} className={secondary}>
              {t`更新`}
            </button>
            <button type="button" onClick={remove} className={secondary}>
              {t`削除`}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-base text-muted">{t`コース上では電波が届かない場所があります。出発前に保存しておくと、オフラインでもこのコースの地図を表示できます（数MB）。`}</p>
          <button type="button" onClick={save} className={buttonStyle("action", "md", "inline-flex w-full")}>
            {t`地図を保存`}
          </button>
        </>
      )}
      {failed === "cancelled" ? (
        <p role="status" className="text-base font-bold">
          {t`保存をキャンセルしました。`}
        </p>
      ) : failed === "full" ? (
        <p role="alert" className="text-base font-bold text-danger">
          {t`端末の空き容量が不足しているため保存できませんでした。不要なデータや保存済みの地図を削除してから、もう一度お試しください。`}
        </p>
      ) : failed ? (
        <p role="alert" className="text-base font-bold text-danger">
          {pack ? t`更新できませんでした。保存済みの地図はそのまま使えます。` : t`保存できませんでした。電波の良い場所でもう一度お試しください。`}
        </p>
      ) : null}
    </section>
      ) : null}
    </>
  );
}
