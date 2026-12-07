"use client";

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";
import { confirmDialog } from "@/components/ConfirmDialog";

const noSubscribe = () => () => {};
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

/** Ctrl+S / ⌘S runs `save`, even from inside a box. The latest `save` is kept in a ref, so the listener is added once. */
export function useSaveShortcut(save: () => void) {
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        latest.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

/**
 * The save bar of every admin editor (2026-12-07, user: Supabase style): it rises at the foot of the page, or of the card a
 * form is opened in, while there are unsaved changes, and holds the way to save (also Ctrl+S / ⌘S) or to throw them away.
 */
export function AdminSaveBar({
  dirty,
  canSave,
  busy,
  onSave,
  onDiscard,
  saveLabel,
  extra,
  inPlace = false,
}: {
  dirty: boolean;
  /** False while something required is missing or a save is running: the button and the shortcut do nothing. */
  canSave: boolean;
  busy: boolean;
  onSave: () => void;
  /** Back to what was saved (asked first). Left out where there is nothing to go back to. */
  onDiscard?: () => void;
  saveLabel?: string;
  /** More buttons before the save button (保存して次へ). */
  extra?: ReactNode;
  /** Opened in a card: the bar stays inside it (the page margins would push it past the border). */
  inPlace?: boolean;
}) {
  const { t } = useLingui();
  const mac = useSyncExternalStore(noSubscribe, isMac, () => false);
  useSaveShortcut(() => {
    if (dirty && canSave && !busy) onSave();
  });
  if (!dirty) return null;
  const discard = async () => {
    if (onDiscard && (await confirmDialog({ title: t`変更を取り消しますか？`, body: t`保存していない変更は消えます。`, yes: t`取り消す` }))) onDiscard();
  };
  return (
    <div role="region" aria-label={t`保存`} className={`sticky bottom-0 z-30 mt-6 flex flex-wrap items-center gap-3 border-t border-line bg-lift py-2.5 shadow-[0_-4px_12px_rgb(0_0_0/0.06)] ${inPlace ? "px-3" : "-mx-4 px-4 lg:-mx-8 lg:px-8"}`}>
      <span aria-hidden="true" className="size-2 rounded-full bg-brand" />
      <p className="mr-auto text-base font-bold" aria-live="polite">
        {t`保存していない変更があります`}
      </p>
      <kbd className="hidden rounded border border-line px-1.5 font-mono text-sm text-muted lg:inline">{mac ? "⌘S" : "Ctrl+S"}</kbd>
      {onDiscard ? (
        <button type="button" onClick={() => void discard()} disabled={busy} className="tap-target rounded-full border border-line px-4 text-base font-bold disabled:opacity-40">
          {t`取り消す`}
        </button>
      ) : null}
      {extra}
      <button type="button" onClick={onSave} disabled={!canSave || busy} className="tap-target rounded-full bg-create px-6 text-base font-bold text-on-create disabled:opacity-40">
        {busy ? t`保存中…` : (saveLabel ?? t`保存`)}
      </button>
    </div>
  );
}
