"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";
import { canGoBack, goBack, watchBack } from "@/lib/back";
import { ChevronLeftIcon } from "./icons";

const typing = (e: KeyboardEvent) => e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]") !== null;

/** Whether Shift is held, outside a text field (a capital letter is not a wish to go anywhere). */
function useShift() {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Shift" && setHeld(e.type === "keydown" && !typing(e));
    const release = () => setHeld(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", release);
    };
  }, []);
  return held;
}

/**
 * The way back on a desktop (a phone and a tablet have it in the top bar): 戻る, to the page before. With Shift held, or
 * with no page before (opened from outside), it names and opens the page above, `href` and `children`.
 */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  const { t } = useLingui();
  const router = useRouter();
  const back = useSyncExternalStore(watchBack, canGoBack, () => false);
  const shift = useShift();
  const onClick = (e: MouseEvent) => {
    // Ctrl, Cmd or the middle button: a new tab with the page above, as with any link.
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // Shift on a link would open a window.
    if (e.shiftKey) router.push(href);
    else if (!goBack()) return;
    e.preventDefault();
  };
  return (
    <Link
      href={href}
      onClick={onClick}
      title={back ? t`Shiftキーを押しながらクリックすると、上の階層のページに移動します。` : undefined}
      className="back-link tap-target inline-flex items-center gap-1 text-lg font-bold text-accent underline underline-offset-4"
    >
      <ChevronLeftIcon />
      {back && !shift ? t`戻る` : children}
    </Link>
  );
}
