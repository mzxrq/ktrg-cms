"use client";

import { useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { ArticleIcon, BellIcon, ChartIcon, ClockIcon, CommentIcon, DocumentIcon, FlagIcon, FuriganaIcon, GearIcon, GlobeIcon, ImageIcon, MapIcon, PencilIcon, PinIcon, RouteIcon, ShopIcon, StampIcon, UserIcon, WarningIcon } from "@/components/admin/admin-icons";

export interface AdminMenuItem {
  key: string;
  href: string;
  label: string;
  icon: ReactNode;
  /** Another address whose pages also light this item (its sub-screens that live elsewhere). */
  alsoUnder?: string;
}
export interface AdminMenuSection {
  title?: string;
  /** A titled section's picture in the rail (the rail shows an untitled section's items themselves). */
  icon?: ReactNode;
  items: AdminMenuItem[];
}

/** Whether this menu item is the open page: the admin home only on itself, the others for everything under them and their `alsoUnder`. */
export function isActiveItem(pathname: string, item: AdminMenuItem): boolean {
  if (item.href === "/admin") return pathname === "/admin";
  return pathname === item.href || pathname.startsWith(`${item.href}/`) || (item.alsoUnder !== undefined && pathname.startsWith(item.alsoUnder));
}

/** The picture beside each list in the menu; a list the app does not know yet gets a plain document. */
const LIST_ICONS: Record<string, ReactNode> = {
  notices: <BellIcon />,
  banners: <ImageIcon />,
  directory: <ShopIcon />,
  places: <PinIcon />,
  stamps: <StampIcon />,
  users: <UserIcon />,
  audit: <ClockIcon />,
  posts: <ArticleIcon />,
  authors: <PencilIcon />,
  comments: <CommentIcon />,
  furigana: <FuriganaIcon />,
};

/**
 * This app's admin menu: which screens, in which groups. The frame (AdminNav) only draws it, so another app built
 * on the same admin lists its own screens here. `lists` are the generic lists the API offers (lib/admin/lists).
 */
export function useAdminMenu(lists: { key: string; title: string }[], isAdmin: boolean): AdminMenuSection[] {
  const { t } = useLingui();
  const base = "/admin";
  const ready: AdminMenuItem[] = [
    // The dashboard is the admin's home (an editor's home is the route list); its page and the API are for an admin only.
    ...(isAdmin ? [{ key: "dashboard", href: base, label: t`ダッシュボード`, icon: <ChartIcon /> }] : []),
    // Every course and place on one map (docs/one-map-editor-design.md).
    { key: "map", href: `${base}/map`, label: t`地図`, icon: <MapIcon /> },
    { key: "routes", href: `${base}/routes`, label: t`コース`, icon: <RouteIcon /> },
    { key: "rallies", href: `${base}/rallies`, label: t`ラリー`, icon: <FlagIcon /> },
    { key: "visits", href: `${base}/visits`, label: t`アクセス解析`, icon: <GlobeIcon /> },
    // The monthly report for the manager: admins only, as its API.
    ...(isAdmin ? [{ key: "report", href: `${base}/report`, label: t`月次レポート`, icon: <DocumentIcon /> }] : []),
    { key: "attention", href: `${base}/attention`, label: t`直すところ`, icon: <WarningIcon /> },
    // Banners live on the home page's screen (ページ > ホーム), and 書き手 and tags in the blog, so they have no line of their own.
    ...lists
      .filter((l) => l.key !== "authors" && l.key !== "tags" && l.key !== "banners")
      .map((l) => ({ key: l.key, href: `${base}/${l.key}`, label: l.title, icon: LIST_ICONS[l.key] ?? <DocumentIcon />, alsoUnder: l.key === "posts" ? `${base}/authors` : undefined })),
    { key: "pages", href: `${base}/pages`, label: t`ページ`, icon: <DocumentIcon />, alsoUnder: `${base}/banners` },
    // The map's look is for an admin only (the API refuses an editor). It sits with the routes (2026-11-16, user: every admin
    // change is site-wide, so "site settings" said nothing).
    ...(isAdmin ? [{ key: "settings", href: `${base}/settings`, label: t`地図の見た目`, icon: <GearIcon /> }] : []),
  ];
  // Menu sections, split by a line. A list the app does not know yet joins the site's content (`rest`).
  const SECTIONS: { title?: string; icon?: ReactNode; keys: string[]; rest?: boolean }[] = [
    { keys: ["attention"] },
    { keys: ["dashboard"] },
    { title: t`コースとラリー`, icon: <RouteIcon />, keys: ["map", "routes", "rallies", "stamps", "places", "directory", "settings"] },
    { title: t`サイトの内容`, icon: <ArticleIcon />, keys: ["notices", "furigana", "pages", "posts"], rest: true },
    { title: t`コミュニティ`, icon: <UserIcon />, keys: ["comments", "users"] },
    { title: t`運営`, icon: <GlobeIcon />, keys: ["visits", "report", "audit"] },
  ];
  const known = new Set(SECTIONS.flatMap((s) => s.keys));
  return SECTIONS.map((s) => ({
    title: s.title,
    icon: s.icon,
    items: [...s.keys.flatMap((k) => ready.filter((r) => r.key === k)), ...(s.rest ? ready.filter((r) => !known.has(r.key)) : [])],
  })).filter((s) => s.items.length > 0);
}
