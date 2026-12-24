"use client";

import { useLingui } from "@lingui/react/macro";
import { BellIcon, BookIcon, DocumentIcon, HomeIcon, MapIcon, RouteIcon, ShopIcon, StampIcon } from "./icons";

/**
 * This app's main pages, in order: the tab bar, the rail and the tablet's menu all show this one list. The frame
 * (TabBar, SiteHeader) only draws it, so another app built on the same frame lists its own pages here.
 */
export function useSiteTabs() {
  const { t } = useLingui();
  return [
    { path: "/", label: t`ホーム`, icon: <HomeIcon /> },
    { path: "/map", label: t`マップ`, icon: <MapIcon /> },
    { path: "/routes", label: t`コース`, icon: <RouteIcon /> },
    { path: "/rallies", label: t`スタンプ`, icon: <StampIcon /> },
  ];
}

/** The pages worth reading beside the main ones: the desktop sidebar's second group, and その他 in the menu. */
export function useMorePages() {
  const { t } = useLingui();
  return [
    { path: "/story", label: t`葛城修験の物語`, icon: <BookIcon /> },
    { path: "/notices", label: t`お知らせ`, icon: <BellIcon /> },
    { path: "/blog", label: t`ブログ`, icon: <DocumentIcon /> },
    { path: "/places", label: t`店舗・施設`, icon: <ShopIcon /> },
  ];
}
