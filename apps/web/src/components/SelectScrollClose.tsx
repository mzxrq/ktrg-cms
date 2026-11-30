"use client";

import { useEffect } from "react";

/**
 * Our drop-down menus (appearance: base-select, globals.css) sit on top of everything and follow their box when the page
 * scrolls, so an open one slid over the sticky top bar. A scroll anywhere but in the list itself now closes it. The browser
 * has no call to close it; taking the box out and putting the same node back does (React keeps it, value unchanged).
 */
export function SelectScrollClose() {
  useEffect(() => {
    // Older Safari and Firefox do not know :open (and keep the system's own menu, which has no such problem).
    if (!CSS.supports("selector(select:open)")) return;
    function onScroll(e: Event) {
      const open = document.querySelector("select:open");
      if (!open || (e.target instanceof Node && open.contains(e.target))) return;
      const parent = open.parentNode;
      const next = open.nextSibling;
      if (parent) parent.insertBefore(open, next);
    }
    // Capture: scrolls of inner panels (the map editor's side list) do not bubble to the window.
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", onScroll, { capture: true });
  }, []);
  return null;
}
