"use client";

import { useEffect } from "react";

/**
 * Runs `onBack` when the browser brings this page back from its back-forward cache (Back from Google, LINE or Apple
 * sign-in). Such a page keeps the state it had when it left, e.g. a button still "busy" because the page was leaving.
 */
export function useBackToPage(onBack: () => void) {
  useEffect(() => {
    const shown = (e: PageTransitionEvent) => {
      if (e.persisted) onBack();
    };
    window.addEventListener("pageshow", shown);
    return () => window.removeEventListener("pageshow", shown);
  }, [onBack]);
}
