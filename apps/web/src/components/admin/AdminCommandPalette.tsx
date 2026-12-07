"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { useLingui } from "@lingui/react/macro";
import { SearchIcon } from "@/components/admin/admin-icons";
import { useAdminMenu } from "./admin-menu";

/**
 * Ctrl+K / ⌘K (or the rail's search button): every admin screen in one list, narrowed as you type; ↑ ↓ choose, Enter opens,
 * Escape closes (2026-12-07, user). The screens are the menu's own (admin-menu.tsx), so the two never differ.
 */
export function AdminCommandPalette({ lists, isAdmin }: { lists: { key: string; title: string }[]; isAdmin: boolean }) {
  const { t } = useLingui();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const opener = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const sections = useAdminMenu(lists, isAdmin);
  const all = sections.flatMap((s) => s.items.map((i) => ({ ...i, section: s.title ?? "" })));
  const q = query.trim().toLowerCase();
  const found = q ? all.filter((i) => `${i.label} ${i.section} ${i.key}`.toLowerCase().includes(q)) : all;
  const chosen = Math.min(at, Math.max(found.length - 1, 0));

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
      <button ref={opener} type="button" onClick={() => setOpen(true)} aria-label={t`ページを探す`} data-tip={t`ページを探す（Ctrl+K）`} data-tip-side="right" className="flex size-10 items-center justify-center rounded-md text-muted hover:bg-lift hover:text-ink [&_svg]:size-5">
        <SearchIcon />
      </button>
      {open
        ? createPortal(
            <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/40 p-4 pt-[12vh]" onPointerDown={(e) => e.target === e.currentTarget && close()}>
              <div role="dialog" aria-modal="true" aria-label={t`ページを探す`} className="flex max-h-[70vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-line bg-lift shadow-xl">
                <div className="flex items-center gap-2 border-b border-line px-3 text-muted [&_svg]:size-5">
                  <SearchIcon />
                  <input
                    autoFocus
                    role="combobox"
                    aria-expanded="true"
                    aria-controls={listId}
                    aria-activedescendant={found[chosen] ? `${listId}-${found[chosen].key}` : undefined}
                    aria-label={t`ページを探す`}
                    placeholder={t`ページの名前を入力`}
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
                  {found.length === 0 ? <li className="px-3 py-2 text-base text-muted">{t`見つかりません`}</li> : null}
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
                      {i.icon}
                      <span className="flex-1">{i.label}</span>
                      <span className="text-sm text-muted">{i.section}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
