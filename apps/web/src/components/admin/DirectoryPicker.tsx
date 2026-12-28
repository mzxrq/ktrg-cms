"use client";

import { useEffect, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { ChevronIcon } from "@/components/admin/admin-icons";
import { useErrorMessages } from "@/components/useErrorMessages";
import { useCategoryNames } from "@/components/map/PlacesPanel";
import { pickList, type DirectoryPlace } from "@/lib/admin/directory-pick";
import { listRequest, type ListAnswer, type ListPage, type OneItem } from "@/lib/admin/lists/list-client";
import type { ErrorKey } from "@/lib/api-error";
import { distanceLabel, placeCategories, type Coord } from "@/lib/places";

const MAX_PAGES = 10;
const chip = "inline-flex h-11 min-h-0 min-w-0 items-center justify-center rounded-full border border-line bg-paper px-3 text-sm font-bold hover:bg-surface disabled:opacity-40";

/** A directory row as the admin list sends it, with what the manager needs. */
interface Row extends DirectoryPlace {
  updatedAt: string;
  routeId: string | null;
  published: boolean;
}

const rowOf = (it: Record<string, unknown>): Row => ({
  id: String(it.id),
  category: String(it.category ?? "other"),
  nameJa: String(it.nameJa ?? ""),
  nameEn: typeof it.nameEn === "string" ? it.nameEn : null,
  lat: typeof it.lat === "number" ? it.lat : Number.NaN,
  lng: typeof it.lng === "number" ? it.lng : Number.NaN,
  address: typeof it.addressJa === "string" ? it.addressJa : null,
  updatedAt: String(it.updatedAt ?? ""),
  routeId: typeof it.routeId === "string" ? it.routeId : null,
  published: it.published === true,
});

/**
 * The "nearby places" of a route: places of the site's directory (parking, vending machines, toilets ...) whose "nearby
 * route" is this one. They are listed on the route's page, open in a small window there, and sit on the big map. A place
 * is linked here, not copied: changes in the directory show up at once, and "unlink" only clears its route. These changes
 * are saved straight away (they belong to the places, not to the route form).
 */
export function NearbyPlacesManager({ routeId, from }: { routeId: string; from: Coord | null }) {
  const { t } = useLingui();
  const names = useCategoryNames();
  const messages = useErrorMessages();
  const [linked, setLinked] = useState<Row[] | null>(null);
  const [all, setAll] = useState<Row[] | null>(null);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [category, setCategory] = useState("parking");
  const [query, setQuery] = useState("");

  // Read again after every change: `version` is what the effects watch.
  const [version, setVersion] = useState(0);
  const [words, setWords] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setWords(query.trim()), 250); // ask the server once typing pauses
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let live = true;
    void (async () => {
      const mine = await listRequest<ListPage>("GET", `directory?filter=${encodeURIComponent(`routeId:${routeId}`)}`);
      if (!live) return;
      if (mine.ok) setLinked(mine.data.items.map(rowOf));
      else setError(mine.key);
    })();
    return () => {
      live = false;
    };
  }, [routeId, version]);

  // The places to offer: the server narrows by kind and words (the list is paged by 50), and every page is read.
  // shortcut: at most MAX_PAGES pages (500 places) are read; narrow with the kind and words when there are more.
  useEffect(() => {
    let live = true;
    void (async () => {
      const found: Row[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < MAX_PAGES; page++) {
        const params = new URLSearchParams();
        if (category) params.append("filter", `category:${category}`);
        if (words) params.set("q", words);
        if (cursor) params.set("cursor", cursor);
        const res: ListAnswer<ListPage> = await listRequest<ListPage>("GET", `directory?${params}`);
        if (!live) return;
        if (!res.ok) return setError(res.key);
        found.push(...res.data.items.map(rowOf));
        cursor = res.data.next;
        if (!cursor) break;
      }
      setAll(found);
    })();
    return () => {
      live = false;
    };
  }, [version, category, words]);

  async function link(row: Row, to: string | null) {
    setBusy(row.id);
    setError(null);
    const res = await listRequest<OneItem>("PATCH", `directory/${row.id}`, { updatedAt: row.updatedAt, routeId: to });
    setBusy(null);
    if (!res.ok) return setError(res.key);
    setVersion((v) => v + 1);
  }

  const candidates = (all ?? []).filter((p) => p.routeId !== routeId);
  // The server has already narrowed by kind and words; this only puts them nearest first.
  const rows = pickList(
    candidates.filter((p) => Number.isFinite(p.lat)),
    { from, category: "", query: "", limit: 100 },
  ) as (Row & { meters: number | null })[];
  const distance = (meters: number | null) => {
    if (meters === null) return null;
    const d = distanceLabel(meters);
    const amount = d.amount;
    const unit = d.unit;
    return t`${amount}${unit}`;
  };

  return (
    <details aria-label={t`周辺の場所`} className="group rounded-xl border border-line bg-paper p-4">
      <summary className="tap-target flex cursor-pointer list-none items-center gap-2 text-lg font-bold [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="inline-flex transition-transform group-open:rotate-90"><ChevronIcon size={18} /></span>
        {t`周辺の場所（駐車場・自販機・トイレなど）`}
        {linked ? <span className="rounded-full bg-surface px-2 text-base">{linked.length}</span> : null}
      </summary>
      <div className="mt-3 flex flex-col gap-3">
      <p className="text-base text-muted">{t`施設一覧のスポットをこのコースに紐づけます。コース詳細ページに「周辺の施設」として表示され、全体マップにもピンが表示されます。変更は即時保存されます。`}</p>
      {error ? (
        <p role="alert" className="text-base font-bold text-danger">
          {messages[error]}
        </p>
      ) : null}

      {linked && linked.length === 0 ? <p className="text-base">{t`紐づけられた施設はまだありません。`}</p> : null}
      <ul className="flex max-h-96 flex-col gap-1 overflow-y-auto">
        {(linked ?? []).map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-surface px-3 py-1.5">
            <span className="min-w-0 flex-1 text-base">
              <span className="font-bold">{p.nameJa}</span>
              <span className="ml-2 text-sm text-muted">{names[(placeCategories as readonly string[]).includes(p.category) ? (p.category as keyof typeof names) : "other"]}</span>
              {p.published ? null : <span className="ml-2 rounded-full border border-dashed border-line px-1.5 text-sm text-muted">{t`下書き`}</span>}
            </span>
            <button type="button" disabled={busy !== null} onClick={() => void link(p, null)} className={chip}>
              {t`解除`}
            </button>
          </li>
        ))}
      </ul>

      <details className="rounded-lg border border-line px-3 py-2">
        <summary className="cursor-pointer text-base font-bold">{t`場所一覧から追加する`}</summary>
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label={t`種類`} value={category} onChange={(e) => setCategory(e.target.value)} className="h-11 min-h-0 rounded-full border border-line bg-paper px-2 text-sm font-bold">
              <option value="">{t`すべて`}</option>
              {placeCategories.map((c) => (
                <option key={c} value={c}>
                  {names[c]}
                </option>
              ))}
            </select>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t`名前で絞り込む`} aria-label={t`名前で絞り込む`} className="h-11 min-h-0 min-w-0 flex-1 rounded-full border border-line bg-paper px-3 text-sm" />
          </div>
          <p className="text-sm text-muted">{from ? t`コースの最初の経由地に近い順です。` : t`経由地を設定すると、近い順に表示されます。`}</p>
          {all && rows.length === 0 ? <p className="text-base">{t`該当する場所はありません。`}</p> : null}
          <ul className="flex max-h-80 flex-col gap-1 overflow-auto">
            {rows.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-lg px-2 py-1 hover:bg-surface">
                <span className="min-w-0 flex-1 text-base">
                  <span className="font-bold">{p.nameJa}</span>
                  <span className="ml-2 text-sm text-muted">{names[(placeCategories as readonly string[]).includes(p.category) ? (p.category as keyof typeof names) : "other"]}</span>
                  {distance(p.meters) ? <span className="ml-2 text-sm tabular-nums">{distance(p.meters)}</span> : null}
                  {p.routeId ? <span className="ml-2 text-sm text-muted">{t`他のコースに紐づけ済み`}</span> : null}
                </span>
                <button type="button" disabled={busy !== null} onClick={() => void link(p, routeId)} className={chip}>
                  {t`このコースに追加`}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </details>
          </div>
    </details>
  );
}
