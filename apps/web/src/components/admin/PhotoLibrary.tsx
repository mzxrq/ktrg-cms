"use client";

import { useEffect, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { Pager } from "@/components/Pager";
import { useErrorMessages } from "@/components/useErrorMessages";
import { errorKeyFromApi, isServerCode, type ErrorKey } from "@/lib/api-error";
import { pageCount, pageSlice } from "@/lib/pager";
import { fileName, filterPhotos, formatSize, sortPhotos, type LibraryPhoto, type PhotoDetails, type SortDir, type SortKey } from "@/lib/admin/photo-library";
import { inputClass, TextInput } from "./fields";
import { CreditInput } from "./CreditInput";
import { api } from "@/lib/api";
import { outcome } from "@/lib/admin/admin-client";
import { ChevronDownIcon, ChevronUpIcon, XIcon } from "@/components/admin/admin-icons";
import { readJson } from "@/lib/read-json";

const PAGE = 30;

type Loaded = { state: "loading" } | { state: "ready"; photos: LibraryPhoto[] } | { state: "error"; key: ErrorKey };

/** GET /admin/uploads: every photo uploaded so far, newest first. */
async function fetchLibrary(): Promise<Loaded> {
  try {
    const res = await fetch("/api/v1/admin/uploads", { credentials: "same-origin" });
    const json = await readJson<{ ok?: unknown; error?: unknown; photos?: unknown }>(res);
    if (res.ok && json?.ok === true && Array.isArray(json.photos)) return { state: "ready", photos: json.photos as LibraryPhoto[] };
    return { state: "error", key: json?.ok === false && isServerCode(json.error) ? json.error : errorKeyFromApi(res.status, json) };
  } catch {
    return { state: "error", key: "network" };
  }
}

/**
 * A button that opens the photo library: the photos already uploaded to the site, so an editor can pick one again
 * instead of uploading it twice. `onPicked` gets the photo's https link, the same as an upload does.
 */
export function PhotoLibraryButton({ onPicked, disabled = false }: { onPicked: (url: string, details: PhotoDetails | null) => void; disabled?: boolean }) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="tap-target inline-flex w-fit items-center rounded-full border border-line px-5 text-lg font-bold disabled:opacity-40"
      >
        {t`アップロード済みの写真から選ぶ`}
      </button>
      {open ? (
        <PhotoLibraryDialog
          onClose={() => setOpen(false)}
          onPick={(photo) => {
            setOpen(false);
            onPicked(photo.url, photo.details ?? null);
          }}
        />
      ) : null}
    </>
  );
}

/**
 * A native <dialog> (focus, Escape and the backdrop come for free), mounted only while open so the list is read fresh. It
 * works like a file picker: a search box, a table sorted by date, name or size (click a heading), or tiles; one click selects
 * a photo, a double click or 「この写真を使う」 chooses it.
 */
function PhotoLibraryDialog({ onClose, onPick }: { onClose: () => void; onPick: (photo: LibraryPhoto) => void }) {
  const { t, i18n } = useLingui();
  const messages = useErrorMessages();
  const ref = useRef<HTMLDialogElement>(null);
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "date", dir: "desc" });
  const [view, setView] = useState<"table" | "tiles">("table");
  const [selected, setSelected] = useState<string | null>(null);
  // The photos are full-size files, so only a page of them is drawn at a time (a long list would pull a lot of data).
  const [page, setPage] = useState(1);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    let current = true;
    void fetchLibrary().then((result) => {
      if (current) setLoaded(result);
    });
    return () => {
      current = false;
    };
  }, []);

  const day = new Intl.DateTimeFormat(i18n.locale === "en" ? "en-GB" : "ja-JP", { dateStyle: "medium" });
  const all = loaded.state === "ready" ? loaded.photos : [];
  const rows = sortPhotos(filterPhotos(all, query), sort.key, sort.dir);
  const pages = pageCount(rows.length, PAGE);
  const here = Math.min(page, pages); // a search or a deletion can leave fewer pages than the one we were on
  const chosen = all.find((p) => p.key === selected) ?? null;

  const heading = (key: SortKey, label: string) => (
    <th scope="col" aria-sort={sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={`px-3 py-2 text-left ${key === "date" ? "hidden sm:table-cell" : ""}`}>
      <button
        type="button"
        onClick={() => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" ? "asc" : "desc" }))}
        className="inline-flex items-center gap-1 text-base font-bold"
      >
        {label}
        {sort.key === key ? sort.dir === "asc" ? <ChevronUpIcon size={18} /> : <ChevronDownIcon size={18} /> : null}
      </button>
    </th>
  );
  const select = (p: LibraryPhoto) => setSelected(p.key);
  const thumb = (p: LibraryPhoto, className: string) => (
    // eslint-disable-next-line @next/next/no-img-element -- a thumbnail of a file in the photo bucket
    <img src={p.url} alt="" loading="lazy" referrerPolicy="no-referrer" className={className} />
  );

  return (
    <dialog
      ref={ref}
      aria-labelledby="photo-library-title"
      onClose={onClose}
      className="m-auto flex h-[90vh] w-[calc(100%-2rem)] max-w-6xl flex-col overflow-hidden rounded-xl border-2 border-ink bg-paper p-0 text-ink backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-3 border-b border-line p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="photo-library-title" className="text-xl font-bold">
              {t`写真ライブラリ`}
            </h2>
            <p className="text-base text-muted">{t`アップロード済みの写真です。選んで「この写真を使う」を押すと、その写真のリンクが入ります。`}</p>
          </div>
          <button type="button" onClick={() => ref.current?.close()} className="tap-target shrink-0 whitespace-nowrap rounded-full border border-line px-5 text-lg font-bold">
            {t`閉じる`}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input type="search" value={query} onChange={(e) => (setQuery(e.target.value), setPage(1))} placeholder={t`名前でさがす`} aria-label={t`名前でさがす`} className={`${inputClass} min-w-48 flex-1`} />
          <label className="flex items-center gap-2 whitespace-nowrap text-base font-bold">
            {t`並べ方`}
            <select
              value={`${sort.key}-${sort.dir}`}
              onChange={(e) => {
                const [key, dir] = e.target.value.split("-") as [SortKey, SortDir];
                setSort({ key, dir });
              }}
              className={`${inputClass} w-auto`}
            >
              <option value="date-desc">{t`新しい順`}</option>
              <option value="date-asc">{t`古い順`}</option>
              <option value="name-asc">{t`名前順`}</option>
              <option value="size-desc">{t`大きい順`}</option>
              <option value="size-asc">{t`小さい順`}</option>
            </select>
          </label>
          <div role="group" aria-label={t`表示`} className="flex gap-1">
            {(["table", "tiles"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`tap-target rounded-full border-2 px-4 text-base font-bold ${view === v ? "border-ink bg-ink text-paper" : "border-line"}`}>
                {v === "table" ? t`一覧` : t`タイル`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* One scroll on a narrow screen; on a wide one the photos and the panel scroll apart. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        {/* No top padding here: the table's sticky heading must sit flush with the top, or rows show above it. */}
        <div className="min-w-0 px-4 pb-4 lg:flex-1 lg:overflow-y-auto">
          {loaded.state === "loading" ? <p className="mt-4 text-lg">{t`読み込んでいます…`}</p> : null}
          {loaded.state === "error" ? (
            <p role="alert" className="mt-4 text-base font-bold text-danger">
              {messages[loaded.key]}
            </p>
          ) : null}
          {loaded.state === "ready" && all.length === 0 ? <p className="mt-4 text-lg">{t`まだ写真がありません。`}</p> : null}
          {loaded.state === "ready" && all.length > 0 && rows.length === 0 ? <p className="mt-4 text-lg">{t`見つかりませんでした。`}</p> : null}
          {rows.length > 0 && view === "table" ? (
            <table className="w-full border-collapse">
              <thead className="sticky top-0 z-10 bg-paper">
                <tr className="border-b-2 border-line">
                  {heading("name", t`名前`)}
                  {heading("date", t`日付`)}
                  {heading("size", t`サイズ`)}
                </tr>
              </thead>
              <tbody>
                {pageSlice(rows, here, PAGE).map((p) => (
                  <tr
                    key={p.key}
                    aria-selected={selected === p.key}
                    onClick={() => select(p)}
                    onDoubleClick={() => onPick(p)}
                    className={`cursor-pointer border-b border-line ${selected === p.key ? "bg-surface outline outline-2 -outline-offset-2 outline-accent" : "hover:bg-surface"}`}
                  >
                    <td className="px-3 py-2">
                      <button type="button" aria-pressed={selected === p.key} onFocus={() => select(p)} className="flex w-full items-center gap-3 text-left text-lg font-bold">
                        {thumb(p, "size-12 shrink-0 rounded-md bg-surface object-cover")}
                        <span className="min-w-0 break-all">{fileName(p.key)}</span>
                      </button>
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-2 text-base text-muted sm:table-cell">{day.format(new Date(p.uploadedAt))}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-base text-muted tabular-nums">{formatSize(p.size)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          {rows.length > 0 && view === "tiles" ? (
            <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3">
              {pageSlice(rows, here, PAGE).map((p) => (
                <li key={p.key}>
                  <button
                    type="button"
                    aria-pressed={selected === p.key}
                    onClick={() => select(p)}
                    onDoubleClick={() => onPick(p)}
                    className={`block w-full rounded-lg p-1.5 text-left ${selected === p.key ? "bg-surface ring-2 ring-accent" : "hover:bg-surface"}`}
                  >
                    {thumb(p, "aspect-square w-full rounded-md bg-surface object-cover")}
                    <span className="mt-1 block truncate px-0.5 text-base">{fileName(p.key)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="mt-4">
            <Pager page={here} pages={pages} onPage={setPage} />
          </div>
        </div>

        {/* The chosen photo, large, with its details: beside the photos on a wide screen, under them on a narrow one. */}
        <aside aria-label={t`この写真の情報`} className="shrink-0 border-t border-line lg:w-96 lg:overflow-y-auto lg:border-l lg:border-t-0">
          {chosen ? (
            <>
              <div className="p-4 pb-0">
                {thumb(chosen, "aspect-[4/3] w-full rounded-md bg-surface object-contain")}
                <p className="mt-2 break-all text-base font-bold">{fileName(chosen.key)}</p>
                <p className="flex gap-4 text-base text-muted tabular-nums">
                  <span>{day.format(new Date(chosen.uploadedAt))}</span>
                  <span>{formatSize(chosen.size)}</span>
                </p>
              </div>
              <PhotoDetailsForm
                key={chosen.key}
                photo={chosen}
                onSaved={(details) => setLoaded((l) => (l.state === "ready" ? { state: "ready", photos: l.photos.map((p) => (p.key === chosen.key ? { ...p, details } : p)) } : l))}
              />
            </>
          ) : (
            <p className="p-4 text-lg text-muted">{t`写真を選んでください。`}</p>
          )}
        </aside>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4">
        <p className="flex min-w-0 items-center gap-2 break-all text-base text-muted">
          {chosen ? `${fileName(chosen.key)}（${formatSize(chosen.size)}）` : t`写真を選んでください。`}
          {chosen ? (
            <button type="button" onClick={() => setSelected(null)} aria-label={t`選ぶのをやめる`} className="tap-target inline-flex shrink-0 items-center justify-center rounded-full bg-surface px-3 text-xl font-bold text-ink">
              <XIcon size={20} />
            </button>
          ) : null}
        </p>
        <button
          type="button"
          disabled={!chosen}
          onClick={() => chosen && onPick(chosen)}
          className="tap-target rounded-full bg-ink px-6 text-lg font-bold text-paper disabled:opacity-40"
        >
          {t`この写真を使う`}
        </button>
      </div>
    </dialog>
  );
}

/**
 * The selected photo's own details (credit, source page, what it shows), saved with the photo: any form that picks it fills
 * its empty fields with them (user, 2026-12-01). A blank clears that detail. The labels are the photo list's own. Notes show
 * here, not in the toast, which would sit behind the open dialog.
 */
function PhotoDetailsForm({ photo, onSaved }: { photo: LibraryPhoto; onSaved: (details: PhotoDetails) => void }) {
  const { t } = useLingui();
  const messages = useErrorMessages();
  const start = photo.details ?? { credit: null, sourceUrl: null, nameJa: null, nameEn: null };
  const [form, setForm] = useState({ credit: start.credit ?? "", sourceUrl: start.sourceUrl ?? "", nameJa: start.nameJa ?? "", nameEn: start.nameEn ?? "" });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = (Object.keys(form) as (keyof typeof form)[]).some((k) => form[k].trim() !== (start[k] ?? ""));
  const edit = (k: keyof typeof form) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setNote(null);
  };
  const orNull = (v: string) => (v.trim() ? v.trim() : null);

  async function save() {
    setBusy(true);
    const res = await outcome(api.admin.uploads.details.put({ url: photo.url, credit: orNull(form.credit), sourceUrl: orNull(form.sourceUrl), nameJa: orNull(form.nameJa), nameEn: orNull(form.nameEn) }));
    setBusy(false);
    if (!res.ok) return setNote({ ok: false, text: messages[res.key] });
    const { credit, sourceUrl, nameJa, nameEn } = res.data.details;
    onSaved({ credit, sourceUrl, nameJa, nameEn });
    setNote({ ok: true, text: t`保存しました。` });
  }

  return (
    <section aria-labelledby="photo-details-title" className="flex flex-col gap-2 p-4">
      <h3 id="photo-details-title" className="text-lg font-bold">
        {t`この写真の情報`}
      </h3>
      <label htmlFor="photo-details-name" className="text-base text-muted">
        {t`名前（写っているもの）`}
      </label>
      <div className="flex flex-col gap-2">
        <TextInput id="photo-details-name" value={form.nameJa} onChange={edit("nameJa")} maxLength={200} placeholder={t`例：本殿`} />
        <TextInput id="photo-details-name-en" lang="en" value={form.nameEn} onChange={edit("nameEn")} maxLength={200} placeholder={t`英語（なくてもよい）`} ariaLabel={t`名前（英語）`} />
      </div>
      <label htmlFor="photo-details-credit" className="text-base text-muted">
        {t`出どころ（撮った人、使用条件）`}
      </label>
      <CreditInput id="photo-details-credit" value={form.credit} onChange={edit("credit")} placeholder={t`例：山田太郎, CC BY-SA 4.0`} />
      <label htmlFor="photo-details-source" className="text-base text-muted">
        {t`元のページ`}
      </label>
      <TextInput id="photo-details-source" value={form.sourceUrl} onChange={edit("sourceUrl")} maxLength={500} placeholder="https://" />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={save} disabled={busy || !changed} className="tap-target w-fit rounded-full border border-line px-5 text-lg font-bold disabled:opacity-40">
          {t`情報を保存`}
        </button>
        {note ? (
          <p role={note.ok ? "status" : "alert"} className={`text-base font-bold ${note.ok ? "" : "text-danger"}`}>
            {note.text}
          </p>
        ) : null}
      </div>
    </section>
  );
}
