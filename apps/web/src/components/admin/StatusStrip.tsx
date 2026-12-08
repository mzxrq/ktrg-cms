"use client";

import type { ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

/**
 * Where an item stands on its way to the public site (2026-12-07, user): 下書き → 公開中, what still stops it, and the one
 * action that moves it on. At the top of an item, so the process is read before the form.
 */
export function StatusStrip({ published, children, action }: { published: boolean; children?: ReactNode; action?: ReactNode }) {
  const { t } = useLingui();
  const done = "rounded-full bg-surface px-3 py-0.5 text-sm font-bold text-muted";
  const now = "rounded-full bg-selected px-3 py-0.5 text-sm font-bold text-on-selected";
  const later = "rounded-full border border-dashed border-line px-3 py-0.5 text-sm font-bold text-muted";
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-line bg-lift p-3">
      <ol aria-label={t`公開まで`} className="flex items-center gap-2">
        <li className={published ? done : now} aria-current={published ? undefined : "step"}>
          {t`下書き`}
        </li>
        <li aria-hidden="true" className="h-px w-6 bg-line" />
        <li className={published ? now : later} aria-current={published ? "step" : undefined}>
          {t`公開中`}
        </li>
      </ol>
      {children ? <div className="min-w-0 flex-[1_1_16rem] text-base">{children}</div> : null}
      {action}
    </div>
  );
}
