"use client";

import { useRouter } from "next/navigation";
import { BookmarkButton } from "@/components/BookmarkButton";
import { buttonStyle } from "@/components/button";
import { NavigationStart } from "@/components/navigation/NavigationHud";
import { OfflinePack } from "@/components/OfflinePack";
import { canNavigate, type MapScreenRoute } from "@/lib/map-screen";
import type { MapSettings } from "@/lib/map-settings";

/**
 * The course page's three actions, one copy: on a phone a bar stuck above the tab bar (ナビ開始, オフライン, ブックマーク), from
 * the width with the sidebar a plain row under the numbers (a stuck bar ran over the sidebar, 2026-12-23). Navigation starts inside the tap (NavigationStart, as on the map: an iPhone allows the
 * voice and the compass question only then) and the map, which shows a running navigation, opens after it.
 */
export function RouteActions({ route, settings }: { route: MapScreenRoute; settings: Pick<MapSettings, "base" | "terrain"> }) {
  const router = useRouter();
  // Stuck to the bottom only with a navigation to start: a bar for a bookmark alone is a wide strip for one small button,
  // so then the row stays under the numbers. data-fixed-bar lets RouteView keep the page's end clear of it.
  const fixed = canNavigate(route);
  const row = "flex flex-wrap items-center gap-2 print:hidden";
  return (
    // Over the navigation's own toast too (--nav-toast), which sits on the tab bar while a navigation runs. z-21: over the
    // page's jump bar (FoldJumps, z-20), which can start at the same height. The shadow fills the gap down to the tab bar,
    // which is a little lower than --tabbar-room.
    <div
      data-fixed-bar={fixed ? "" : undefined}
      className={
        fixed
          ? `${row} fixed inset-x-0 bottom-[calc(var(--tabbar-room)+var(--bar-inset)+var(--nav-toast,0px))] z-21 border-t border-line/30 bg-paper px-4 py-2 shadow-[0_1.5rem_0_var(--color-paper)] md:justify-center wide:static wide:mt-4 wide:justify-start wide:shadow-none wide:border-0 wide:bg-transparent wide:p-0`
          : `${row} mt-4`
      }
    >
      <NavigationStart route={route} more={null} compact={buttonStyle("primary", "md", "inline-flex min-w-0 flex-[2] whitespace-nowrap md:max-w-md [&_svg]:shrink-0")} onStarted={() => router.push(`/map?route=${encodeURIComponent(route.id)}`)} />
      <OfflinePack routeId={route.id} area={route.area} settings={settings} />
      <BookmarkButton id={route.id} compact />
    </div>
  );
}
