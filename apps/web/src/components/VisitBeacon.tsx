"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { visitKind } from "@/lib/visit-kind";

/**
 * Tells the site a page was opened, once per page: the page's address, whether this browser has been here before, and
 * whether it has a touch screen (to tell an iPad from a Mac). No id of any kind; see the privacy policy. Nothing is
 * shown, and a failure is ignored.
 */
export function VisitBeacon() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!pathname || last.current === pathname) return;
    last.current = pathname;
    try {
      // A browser that asks not to be tracked gets no note saved; the server counts it without a raw row.
      const optedOut = navigator.doNotTrack === "1" || (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
      const about = optedOut ? {} : { ...visitKind(() => window.localStorage, () => window.sessionStorage), touch: navigator.maxTouchPoints > 1 };
      void fetch("/api/v1/visits", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: pathname, ...about }), keepalive: true, credentials: "omit" }).catch(() => undefined);
    } catch {
      // counting must never get in the way of the page
    }
  }, [pathname]);
  return null;
}
