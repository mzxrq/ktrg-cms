"use client";

import { useRouter } from "next/navigation";
import { BookmarkButton } from "@/components/BookmarkButton";
import { buttonStyle } from "@/components/button";
import { NavigationStart } from "@/components/navigation/NavigationHud";
import { OfflinePack } from "@/components/OfflinePack";
import type { MapScreenRoute } from "@/lib/map-screen";
import type { MapSettings } from "@/lib/map-settings";

/**
 * The course page's three actions, one copy: on a phone a bar stuck above the tab bar (ナビ開始, オフライン, ブックマーク), from
 * @4xl a plain row under the numbers. Navigation starts inside the tap (NavigationStart, as on the map: an iPhone allows the
 * voice and the compass question only then) and the map, which shows a running navigation, opens after it.
 */
export function RouteActions({ route, settings }: { route: MapScreenRoute; settings: Pick<MapSettings, "base" | "terrain"> }) {
  const router = useRouter();
  return (
    // Over the navigation's own toast too (--nav-toast), which sits on the tab bar while a navigation runs.
    <div className="fixed inset-x-0 bottom-[calc(var(--tabbar-room)+var(--bar-inset)+var(--nav-toast,0px))] z-20 flex flex-wrap items-center gap-2 border-t border-line/30 bg-paper px-4 py-2 print:hidden @4xl:static @4xl:mt-4 @4xl:border-0 @4xl:bg-transparent @4xl:p-0">
      <NavigationStart route={route} more={null} compact={buttonStyle("primary", "md", "inline-flex min-w-0 flex-[2] whitespace-nowrap [&_svg]:shrink-0")} onStarted={() => router.push(`/map?route=${encodeURIComponent(route.id)}`)} />
      <OfflinePack routeId={route.id} area={route.area} settings={settings} />
      <BookmarkButton id={route.id} compact />
    </div>
  );
}
