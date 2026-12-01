"use client";

import { useLingui } from "@lingui/react/macro";
import { HomeIcon, MapIcon, RouteIcon, StampIcon } from "./icons";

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
