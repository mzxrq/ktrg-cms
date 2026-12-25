"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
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

// The icon rail (user, 2026-12-08, as Supabase's sidebar control): icons only, icons with their names, or names on hover.
export type RailMode = "collapsed" | "expanded" | "hover";
const RAIL_KEY = "admin-rail";
let railInMemory: RailMode = "collapsed";

function readRail(): RailMode {
  try {
    const v = window.localStorage.getItem(RAIL_KEY);
    return v === "expanded" || v === "hover" ? v : "collapsed";
  } catch {
    return railInMemory;
  }
}

const Sidebar = createContext<{ hidden: boolean; toggle: () => void; rail: RailMode; setRail: (mode: RailMode) => void }>({
  hidden: false,
  toggle: () => {},
  rail: "collapsed",
  setRail: () => {},
});

/** Whether the section panel beside the rail is folded away. */
export const useSidebar = () => useContext(Sidebar);

// A page can put its own menu in the section panel (the course workspace's sections, as Supabase's Settings): the panel gives
// a slot element, the page claims it while it is open, and the default list steps aside.
const Slot = createContext<{ el: HTMLElement | null; setEl: (el: HTMLElement | null) => void; claimed: boolean; setClaimed: (on: boolean) => void }>({
  el: null,
  setEl: () => {},
  claimed: false,
  setClaimed: () => {},
});

/** For the section panel: where a page's menu goes, and whether one is there. */
export const usePanelSlot = () => useContext(Slot);

/**
 * For a page: claims the section panel while `on`, and returns the element to portal its menu into (null when there is no
 * panel, as when it is folded away or on a phone: the page then shows its menu itself).
 */
export function useAdminPanel(on: boolean): HTMLElement | null {
  const { el, setClaimed } = useContext(Slot);
  useEffect(() => {
    if (!on) return;
    setClaimed(true);
    return () => setClaimed(false);
  }, [on, setClaimed]);
  return on ? el : null;
}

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

  const railMode = useSyncExternalStore(subscribe, readRail, () => "collapsed" as const);
  const setRail = (mode: RailMode) => {
    railInMemory = mode;
    try {
      window.localStorage.setItem(RAIL_KEY, mode);
    } catch {
      // Not stored: the choice lasts until the page is closed.
    }
    window.dispatchEvent(new Event(CHANGED));
  };
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [claimed, setClaimed] = useState(false);

  return (
    <Slot.Provider value={{ el, setEl, claimed, setClaimed }}>
    <Sidebar.Provider value={{ hidden, toggle, rail: railMode, setRail }}>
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
    </Slot.Provider>
  );
}

/**
 * The rail's sidebar control (wide screens only: a phone has its own menu button): how the rail shows (icons, icons with
 * names, names on hover), and below a line the fold of the section panel.
 */
export function SidebarToggle() {
  const { t } = useLingui();
  const { hidden, toggle, rail, setRail } = useContext(Sidebar);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  // While open: a tap outside or Escape closes it (Escape puts focus back on the button), as the profile menu.
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>("[role=menuitemradio]")?.focus();
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const title = t`サイドバーの表示`;
  const modes: { mode: RailMode; label: string }[] = [
    { mode: "expanded", label: t`常に開く` },
    { mode: "collapsed", label: t`折りたたむ` },
    { mode: "hover", label: t`マウスを重ねたときに開く` },
  ];
  const row = "flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-left text-base hover:bg-surface";
  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((on) => !on)}
        aria-expanded={open}
        aria-controls={id}
        aria-haspopup="menu"
        aria-label={title}
        data-tip={open ? undefined : title}
        data-tip-side="right"
        className="flex size-10 items-center justify-center rounded-md text-muted hover:bg-lift hover:text-ink [&_svg]:size-5"
      >
        <PanelIcon />
      </button>
      {open ? (
        <div id={id} role="menu" aria-label={title} className="absolute bottom-0 left-full z-50 ml-2 w-60 rounded-lg border border-line bg-paper p-1 shadow-xl">
          <p className="border-b border-line px-2 pb-1.5 pt-1 text-sm font-bold text-muted">{title}</p>
          {modes.map((m) => (
            <button key={m.mode} type="button" role="menuitemradio" aria-checked={rail === m.mode} onClick={() => setRail(m.mode)} className={row}>
              {/* The chosen one is marked by a dot, as Supabase; the state itself is aria-checked. */}
              <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${rail === m.mode ? "bg-ink" : ""}`} />
              {m.label}
            </button>
          ))}
          <div className="my-1 border-t border-line" />
          <button type="button" role="menuitem" onClick={toggle} aria-controls="admin-sidebar" className={row}>
            <span aria-hidden="true" className="size-1.5 shrink-0" />
            {hidden ? t`メニューを表示` : t`メニューを隠す`}
          </button>
        </div>
      ) : null}
    </div>
  );
}
