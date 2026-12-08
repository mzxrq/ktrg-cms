"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { useState, type ReactNode } from "react";
import { usePanelSlot, useSidebar } from "./AdminFrame";
import { isActiveItem, useAdminMenu, type AdminMenuSection } from "./admin-menu";

// The wide-screen menu (2026-12-07, user: Supabase style): a rail of icons, one per screen without a section and one per section,
// and beside it a panel with the open section's screens. On a phone AdminNav's drawer lists everything instead.

type MenuProps = { lists: { key: string; title: string }[]; isAdmin: boolean };

const railButton = "flex size-10 items-center justify-center rounded-md [&_svg]:size-5";

function openSection(sections: AdminMenuSection[], pathname: string): AdminMenuSection | null {
  return sections.find((s) => s.title !== undefined && s.items.some((i) => isActiveItem(pathname, i))) ?? null;
}

/** The icon rail: `top` above the screens (the site link), `bottom` at its foot (the fold button, the profile). */
export function AdminRail({ lists, isAdmin, top, bottom }: MenuProps & { top: ReactNode; bottom: ReactNode }) {
  const { t } = useLingui();
  const pathname = usePathname() ?? "";
  const sections = useAdminMenu(lists, isAdmin);
  const open = openSection(sections, pathname);
  // A section's icon opens its first screen; a screen without a section is its own icon.
  const entries = sections.flatMap((s) =>
    s.title !== undefined
      ? [{ key: s.title, href: s.items[0]!.href, label: s.title, icon: s.icon, active: s === open }]
      : s.items.map((i) => ({ key: i.key, href: i.href, label: i.label, icon: i.icon, active: isActiveItem(pathname, i) })),
  );
  const { rail } = useSidebar();
  // Expand on hover: the rail keeps its icon width in the page and opens over it while the pointer or the keyboard is in it.
  const [peek, setPeek] = useState(false);
  const wide = rail === "expanded" || (rail === "hover" && peek);
  return (
    <div className={`sticky top-0 z-20 hidden h-screen shrink-0 lg:block ${rail === "expanded" ? "w-56" : "w-14"}`}>
      <div
        data-folded={wide ? "false" : "true"}
        onPointerEnter={() => setPeek(true)}
        onPointerLeave={() => setPeek(false)}
        onFocus={() => setPeek(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPeek(false);
        }}
        className={`group absolute inset-y-0 left-0 flex flex-col gap-1 border-r border-line bg-surface px-2 py-3 motion-safe:transition-[width] ${wide ? "w-56 items-stretch" : "w-14 items-center"} ${rail === "hover" && peek ? "shadow-xl" : ""}`}
      >
        <div className={`flex flex-col gap-1 ${wide ? "items-start" : "items-center"}`}>{top}</div>
        <nav aria-label={t`管理メニュー`} className={`mt-2 flex flex-col gap-1 ${wide ? "items-stretch" : "items-center"}`}>
          {entries.map((e) => (
            <Link
              key={e.key}
              href={e.href}
              aria-label={wide ? undefined : e.label}
              data-tip={wide ? undefined : e.label}
              data-tip-side="right"
              aria-current={e.active ? "page" : undefined}
              className={`${wide ? "flex h-10 items-center gap-3 rounded-md px-2.5 text-base [&_svg]:size-5 [&_svg]:shrink-0" : railButton} ${e.active ? "bg-lift text-ink shadow-md" : "text-muted hover:bg-lift hover:text-ink"}`}
            >
              {e.icon}
              {wide ? <span className="truncate">{e.label}</span> : null}
            </Link>
          ))}
        </nav>
        <div className={`mt-auto flex flex-col gap-2 pt-3 ${wide ? "items-start" : "items-center"}`}>{bottom}</div>
      </div>
    </div>
  );
}

/**
 * The panel beside the rail: the open section's screens. On a screen of no section (the dashboard, 直すところ) it lists
 * those screens, so the panel never comes and goes (2026-12-07, user). Folded away: no panel.
 */
export function AdminSectionPanel({ lists, isAdmin }: MenuProps) {
  const { t } = useLingui();
  const pathname = usePathname() ?? "";
  const { hidden } = useSidebar();
  const sections = useAdminMenu(lists, isAdmin);
  const section = openSection(sections, pathname) ?? { title: undefined, items: sections.filter((s) => s.title === undefined).flatMap((s) => s.items) };
  const { setEl, claimed } = usePanelSlot();
  if (hidden || (section.items.length === 0 && !claimed)) return null;
  return (
    <nav id="admin-sidebar" aria-label={section.title ?? t`管理メニュー`} className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-line bg-lift p-3 lg:flex">
      {/* A page's own menu (useAdminPanel) goes here, in place of the section's list. */}
      <div ref={setEl} className="contents" />
      {!claimed && section.title ? <p className="px-2 pb-2 text-sm font-bold text-muted">{section.title}</p> : null}
      {claimed ? null : section.items.map((item) => {
        const active = isActiveItem(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-9 items-center gap-2.5 rounded-md px-2 text-base [&_svg]:size-[1.125rem] [&_svg]:shrink-0 ${active ? "bg-surface font-bold text-ink shadow-[inset_2px_0_0_var(--color-brand)]" : "text-muted hover:bg-surface hover:text-ink"}`}
          >
            {item.icon}
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
