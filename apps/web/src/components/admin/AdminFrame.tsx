"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";
import { PanelIcon } from "@/components/admin/admin-icons";
import { Toaster } from "./Toaster";

// A new key (2026-12-07): the old one meant "fold the menu to icons", and must not hide the new section panel.
const KEY = "admin-panel-hidden";
const CHANGED = "admin-sidebar-changed";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange); // another tab changed it
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

// Kept in memory too, so the button still works in a browser that blocks storage (it just is not remembered).
let inMemory = false;

function readHidden(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return inMemory;
  }
}

const Sidebar = createContext<{ hidden: boolean; toggle: () => void }>({ hidden: false, toggle: () => {} });

/** Whether the section panel beside the rail is folded away. */
export const useSidebar = () => useContext(Sidebar);

/**
 * Every admin page: on a wide screen the icon rail, the open section's panel and the page; on a phone a bar on top (the menu
 * button opens a drawer). The panel can fold away to give the page more width; the choice is remembered in this browser (a
 * convenience, so a blocked store just means "shown").
 */
export function AdminFrame({ rail, panel, bar, children }: { rail: ReactNode; panel: ReactNode; bar: ReactNode; children: ReactNode }) {
  // Read from the browser's storage as an external value: shown on the server and while hydrating, then what was chosen.
  const hidden = useSyncExternalStore(subscribe, readHidden, () => false);
  const toggle = () => {
    inMemory = !hidden;
    try {
      window.localStorage.setItem(KEY, hidden ? "0" : "1");
    } catch {
      // Not stored: the choice lasts until the page is closed.
    }
    window.dispatchEvent(new Event(CHANGED));
  };

  return (
    <Sidebar.Provider value={{ hidden, toggle }}>
      <div className="min-h-screen bg-paper text-ink lg:flex">
        {rail}
        {panel}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 border-b border-line bg-lift p-3 lg:hidden">{bar}</div>
          {children}
        </div>
        <Toaster />
      </div>
    </Sidebar.Provider>
  );
}

/** The rail's button that folds the section panel away, or opens it again (wide screens only: a phone has its own menu button). */
export function SidebarToggle() {
  const { t } = useLingui();
  const { hidden, toggle } = useContext(Sidebar);
  const label = hidden ? t`メニューを出す` : t`メニューを隠す`;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={!hidden}
      aria-controls="admin-sidebar"
      aria-label={label}
      data-tip={label}
      data-tip-side="right"
      className="flex size-10 items-center justify-center rounded-md text-muted hover:bg-lift hover:text-ink [&_svg]:size-5"
    >
      <PanelIcon />
    </button>
  );
}
