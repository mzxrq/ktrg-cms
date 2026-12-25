"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLingui } from "@lingui/react/macro";
import { SearchIcon } from "@/components/admin/admin-icons";
import { outcome } from "@/lib/admin/admin-client";
import { itemHref, itemName, pick, type ListMeta } from "@/lib/admin/lists/config";
import { listRequest, type ListPage } from "@/lib/admin/lists/list-client";
import type { AdminRouteSummary } from "@/lib/admin/types";
import { api } from "@/lib/api";
import { useAdminMenu } from "./admin-menu";

/** The lists whose rows the finder searches too (their own `?q=` search), besides the courses. */
const SEARCHED = ["places", "directory", "posts", "notices", "users"];
type Hit = { key: string; href: string; label: string; section: string; icon?: ReactNode };

/**
 * Ctrl+K / ⌘K (or the rail's search button): every admin screen in one list, narrowed as you type; ↑ ↓ choose, Enter opens,
 * Escape closes (2026-12-07, user). The screens are the menu's own (admin-menu.tsx), so the two never differ. From two
 * letters it also finds content (courses, waypoints, places, posts, notices, members), named and linked as their lists do.
 */
export function AdminCommandPalette({ lists, metas, isAdmin }: { lists: { key: string; title: string }[]; metas: ListMeta[]; isAdmin: boolean }) {
  const { t, i18n } = useLingui();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const [hits, setHits] = useState<{ q: string; rows: Hit[] }>({ q: "", rows: [] });
  const routes = useRef<AdminRouteSummary[] | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const sections = useAdminMenu(lists, isAdmin);
  const all: Hit[] = sections.flatMap((s) => s.items.map((i) => ({ key: i.key, href: i.href, label: i.label, icon: i.icon, section: s.title ?? "" })));
  const q = query.trim().toLowerCase();
  const pages = q ? all.filter((i) => `${i.label} ${i.section} ${i.key}`.toLowerCase().includes(q)) : all;
  const searching = q.length >= 2 && hits.q !== q;
  const found = [...pages, ...(q.length >= 2 && hits.q === q ? hits.rows : [])];
  const chosen = Math.min(at, Math.max(found.length - 1, 0));

  // The content search, a moment after typing stops; an answer for an older query is dropped.
  useEffect(() => {
    if (!open || q.length < 2) return;
    let stale = false;
    const timer = setTimeout(async () => {
      if (!routes.current) {
        const r = await outcome(api.admin.routes.get());
        routes.current = r.ok ? (r.data.routes as unknown as AdminRouteSummary[]) : [];
      }
      const courses: Hit[] = routes.current
        .filter((r) => `${r.nameJa} ${r.nameEn ?? ""}`.toLowerCase().includes(q))
        .slice(0, 5)
        .map((r) => ({ key: `route-${r.id}`, href: `/admin/routes/${r.id}`, label: i18n.locale === "en" && r.nameEn ? r.nameEn : r.nameJa, section: t`コース` }));
      const rows = await Promise.all(
        metas
          .filter((m) => SEARCHED.includes(m.key))
          .map(async (m) => {
            const res = await listRequest<ListPage>("GET", `${m.key}?q=${encodeURIComponent(q)}`);
            if (!res.ok) return [];
            return res.data.items.slice(0, 5).flatMap((item): Hit[] => {
              const href = itemHref(m, item);
              return href ? [{ key: `${m.key}-${item.id}`, href, label: itemName(m, item, i18n.locale) || item.id, section: pick(m.title, i18n.locale) }] : [];
            });
          }),
      );
      if (!stale) setHits({ q, rows: [...courses, ...rows.flat()] });
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [open, q, metas, i18n.locale, t]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const close = () => {
    setOpen(false);
    setQuery("");
    setAt(0);
    opener.current?.focus();
  };
  const go = (href: string) => {
    close();
    router.push(href);
  };
  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === "Escape") close();
    else if (e.key === "ArrowDown") setAt((chosen + 1) % Math.max(found.length, 1));
    else if (e.key === "ArrowUp") setAt((chosen - 1 + found.length) % Math.max(found.length, 1));
    else if (e.key === "Enter" && found[chosen]) go(found[chosen].href);
    else return;
    e.preventDefault();
  };

  return (
    <>
      <button ref={opener} type="button" onClick={() => setOpen(true)} aria-label={t`ページを検索`} data-tip={t`ページを検索（Ctrl+K）`} data-tip-side="right" className="flex size-10 items-center justify-center rounded-md text-muted hover:bg-lift hover:text-ink [&_svg]:size-5">
        <SearchIcon />
      </button>
      {open
        ? createPortal(
            <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/40 p-4 pt-[12vh]" onPointerDown={(e) => e.target === e.currentTarget && close()}>
              <div role="dialog" aria-modal="true" aria-label={t`ページを検索`} className="flex max-h-[70vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-line bg-lift shadow-xl">
                <div className="flex items-center gap-2 border-b border-line px-3 text-muted [&_svg]:size-5">
                  <SearchIcon />
                  <input
                    autoFocus
                    role="combobox"
                    aria-expanded="true"
                    aria-controls={listId}
                    aria-activedescendant={found[chosen] ? `${listId}-${found[chosen].key}` : undefined}
                    aria-label={t`ページを検索`}
                    placeholder={t`ページ名を入力`}
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setAt(0);
                    }}
                    onKeyDown={onKeyDown}
                    className="min-h-12 flex-1 bg-transparent text-base text-ink outline-none"
                  />
                  <kbd className="rounded border border-line px-1.5 font-mono text-sm">Esc</kbd>
                </div>
                <ul id={listId} role="listbox" aria-label={t`ページ`} className="overflow-y-auto p-1.5">
                  {found.length === 0 && !searching ? <li className="px-3 py-2 text-base text-muted">{t`該当するページはありません`}</li> : null}
                  {found.map((i, n) => (
                    <li
                      key={i.key}
                      id={`${listId}-${i.key}`}
                      role="option"
                      aria-selected={n === chosen}
                      onPointerMove={() => setAt(n)}
                      onClick={() => go(i.href)}
                      className={`flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-3 text-base [&_svg]:size-[1.125rem] [&_svg]:text-muted ${n === chosen ? "bg-surface font-bold" : ""}`}
                    >
                      <span aria-hidden="true" className="flex w-[1.125rem] shrink-0">{i.icon ?? null}</span>
                      <span className="flex-1">{i.label}</span>
                      <span className="text-sm text-muted">{i.section}</span>
                    </li>
                  ))}
                  {searching ? <li className="px-3 py-2 text-base text-muted">{t`検索中…`}</li> : null}
                </ul>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
