"use client";

import { DraftPositionNote, NoStampChip } from "@/components/StopParts";
import Link from "next/link";
import { Trans, useLingui } from "@lingui/react/macro";
import { StatusWord } from "@/components/StatusWord";
import type { SpotStatus } from "@/lib/content";
import { XIcon } from "@/components/icons";
import { buttonStyle } from "@/components/button";
import type { FlyStop } from "@/lib/fly-along";
import type { ReactNode } from "react";

/** The small card shown over the map (at its bottom) when a stop is tapped. The full sheet is its own page. */
export function StopCard({
  order,
  name,
  nameLang,
  status,
  href,
  noStamp = false,
  draft,
  onClose,
  bare = false,
  fly,
  variant = "card",
  action,
}: {
  /** null for a side trip (寄り道): no number. */
  order: number | null;
  name: string;
  nameLang: "ja" | "en";
  status: SpotStatus;
  href: string;
  /** A place where no stamp can be collected. */
  noStamp?: boolean;
  draft: boolean;
  /** Given when the card lies over the map: a close button at its corner. */
  onClose?: () => void;
  /** Inside the map's stepper, which already shows the name (user, 2026-11-26): no frame and no name; ✕ beside the status. */
  bare?: boolean;
  /** What the fly-along shows here (lib/fly-along.ts): its photo, its short line, and 寄り道におすすめ for a side trip. The
   *  stepper's card is the fly-along's card too (user, 2026-11-26: no second card). */
  fly?: FlyStop;
  /** "paused": the card the fly-along shows while it waits at a stop: a large photo, the name and its note, nothing to press. */
  variant?: "card" | "paused";
  /** A button beside 詳細を見る (the enlarged map's ルート再生). */
  action?: ReactNode;
}) {
  const { t } = useLingui();
  const close = onClose ? (
    <button type="button" onClick={onClose} aria-label={t`閉じる`} className="tap-target -mr-2 -mt-2 inline-flex shrink-0 items-center justify-center">
      <XIcon />
    </button>
  ) : null;
  if (variant === "paused") {
    return (
      <div className="flex flex-col gap-2 overflow-hidden rounded-xl bg-paper pb-3 shadow-md" role="status">
        {fly?.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={fly.photo} alt="" className="h-30 w-full object-cover" />
        ) : null}
        <p className="px-3 text-xl font-bold leading-snug">
          {order === null ? "" : `${order}. `}<span lang={nameLang}>{name}</span>
        </p>
        {fly?.note ? (
          <p lang={fly.noteLang} className="px-3 text-base">
            {fly.note}
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <div className={bare ? "flex flex-col gap-2" : "flex flex-col gap-2 rounded-xl border-2 border-line bg-paper p-3"} role="status">
      {bare ? null : (
        <div className="flex items-start justify-between gap-2">
          <p className="text-xl font-bold leading-snug">
            {order === null ? "" : `${order}. `}<span lang={nameLang}>{name}</span>
          </p>
          {close}
        </div>
      )}
      <div className="flex gap-3">
        {fly?.photo ? (
          // A photo from our own storage or a listed host (checked on save); next/image would need every host configured.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={fly.photo} alt="" className="size-24 shrink-0 rounded-lg object-cover" />
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-start justify-between gap-2">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-lg">
              <StatusWord status={status} />
              {noStamp ? <NoStampChip /> : null}
            </p>
            {bare ? close : null}
          </div>
          {fly?.recommended ? (
            <span className="self-start rounded-full bg-surface px-2 text-base font-bold text-accent">
              <Trans>寄り道におすすめ</Trans>
            </span>
          ) : null}
          {fly?.note ? (
            <p lang={fly.noteLang} className="line-clamp-3 text-base">
              {fly.note}
            </p>
          ) : null}
          {draft ? <DraftPositionNote /> : null}
          {/* With an action beside it (the enlarged map's ルート再生) the link steps back to outlined and they share the row. */}
          <div className="flex flex-wrap gap-2">
            <Link href={href} className={action ? buttonStyle("secondary", "md", "inline-flex flex-1 whitespace-nowrap") : buttonStyle("primary", "md", "inline-flex self-start")}>
              <Trans>詳細を見る</Trans>
            </Link>
            {action}
          </div>
        </div>
      </div>
    </div>
  );
}
