"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { WIDE_QUERY, watchQuery } from "@/lib/screen";

const subscribe = (onChange: () => void) => watchQuery(WIDE_QUERY, onChange);

/** Something only the desktop layout has and a phone should not even load (a second map); hiding it with CSS would still load it. */
export function WideOnly({ children }: { children: ReactNode }) {
  return useSyncExternalStore(subscribe, () => window.matchMedia(WIDE_QUERY).matches, () => false) ? children : null;
}
