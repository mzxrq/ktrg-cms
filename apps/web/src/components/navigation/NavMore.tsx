"use client";

import { useRef, type MouseEvent, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";
import { buttonStyle } from "@/components/button";
import { MenuIcon } from "@/components/icons";
import { NavTargetPicker } from "./NavTargetPicker";

/** The look of the three buttons under the walk: a picture over its word, the same size each. */
export const navToolClass = (on = false) =>
  `tap-target flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border border-ink px-1 text-base font-bold leading-tight ${on ? "bg-ink text-paper" : "bg-paper text-ink"}`;

/**
 * 「その他」: what a walker looks at now and then (the course so far, the climb ahead) and does rarely (another destination,
 * ending), so the walking screen itself holds only the instruction, the next stop and the stamp. `children` is the figures.
 */
export function NavMore({ children, onEnd }: { children: ReactNode; onEnd: () => void }) {
  const { t } = useLingui();
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();
  const closeOnBackdrop = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) close();
  };
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={navToolClass()}>
        <MenuIcon />
        {t`その他`}
      </button>
      {/* The same sheet as the target picker: rule 1 of docs/navigation-v2-plan.md, and a tap on the dimmed map closes it. */}
      <dialog
        ref={dialog}
        aria-label={t`ナビの詳細と操作`}
        onClick={closeOnBackdrop}
        className="nav-sheet mx-0 mb-0 mt-auto max-h-[85dvh] w-full max-w-none flex-col overflow-hidden rounded-t-3xl bg-paper text-ink backdrop:bg-black/60 open:flex md:m-auto md:w-[calc(100%-2rem)] md:max-w-sm md:rounded-lg"
      >
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pb-4 pt-5">{children}</div>
        <div data-nav-footer className="flex shrink-0 flex-col gap-2 border-t border-line px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pt-4 md:pb-5">
          <NavTargetPicker onPicked={close} />
          <button
            type="button"
            onClick={() => {
              close();
              onEnd();
            }}
            className={buttonStyle("secondary", "md", "flex w-full")}
          >
            {t`ナビを終了`}
          </button>
          <button type="button" onClick={close} className={buttonStyle("primary", "md", "flex w-full")}>
            {t`閉じる`}
          </button>
        </div>
      </dialog>
    </>
  );
}
