"use client";

import { useEffect, useRef } from "react";

/**
 * The one tooltip of the admin: the words of any [data-tip] control (it keeps its aria-label for screen readers), shown on
 * mouse hover or keyboard focus. A popover in the top layer, not a CSS ::after: an ::after was clipped by any scroll box around
 * its control (and grew it a scrollbar) and was drawn under an open modal <dialog>. Below the control, or to its right with
 * data-tip-side="right".
 */
export function AdminTooltip() {
  const tip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = tip.current;
    if (!el) return;
    let owner: HTMLElement | null = null;
    const hide = () => {
      owner = null;
      if (el.matches(":popover-open")) el.hidePopover();
    };
    const show = (target: HTMLElement) => {
      owner = target;
      el.textContent = target.dataset.tip ?? "";
      // Shown again each time, so it goes on top of a modal opened since.
      if (el.matches(":popover-open")) el.hidePopover();
      el.showPopover();
      const r = target.getBoundingClientRect();
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const right = target.dataset.tipSide === "right";
      const left = right ? r.right + 8 : r.left + r.width / 2 - w / 2;
      const top = right ? r.top + r.height / 2 - h / 2 : r.bottom + 6;
      // Kept inside the window, so a tip at the edge is not cut off.
      el.style.left = `${Math.max(4, Math.min(left, window.innerWidth - w - 4))}px`;
      el.style.top = `${Math.max(4, Math.min(top, window.innerHeight - h - 4))}px`;
    };
    const tipOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>("[data-tip]") : null);
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const target = tipOf(e.target);
      if (target && target !== owner) show(target);
    };
    const out = (e: PointerEvent) => {
      if (owner && !owner.contains(e.relatedTarget as Node | null)) hide();
    };
    const focusIn = (e: FocusEvent) => {
      const target = tipOf(e.target);
      if (target && target.matches(":focus-visible")) show(target);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") hide();
    };
    document.addEventListener("pointerover", over);
    document.addEventListener("pointerout", out);
    document.addEventListener("focusin", focusIn);
    document.addEventListener("focusout", hide);
    // A click may remove or move its control (the join button of the reading editor does), and a scroll moves it.
    document.addEventListener("click", hide, true);
    document.addEventListener("scroll", hide, true);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerover", over);
      document.removeEventListener("pointerout", out);
      document.removeEventListener("focusin", focusIn);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("click", hide, true);
      document.removeEventListener("scroll", hide, true);
      document.removeEventListener("keydown", key);
    };
  }, []);
  return (
    <div
      ref={tip}
      popover="manual"
      aria-hidden="true"
      className="pointer-events-none fixed inset-auto m-0 whitespace-nowrap rounded border-0 bg-ink px-2 py-1.5 text-[0.8125rem] font-semibold leading-none text-paper"
    />
  );
}
