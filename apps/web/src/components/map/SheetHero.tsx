"use client";

import { focusStyle } from "@/lib/photo-focus";
import Image from "next/image";
import { useState, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";
import { ChevronLeftIcon } from "@/components/icons";
import { CreditBadge, CreditCaption } from "@/components/PhotoCredit";
import type { MapPhoto } from "@/lib/map-screen";

/**
 * The top of a course's or a stop's sheet.
 *
 * A phone (2026-12-04, user): the name at the top left with a round ✕ at the right (back to where the visitor came from), then
 * a low photo. Its credit shows only when the photo is tapped, so nobody takes the photographer for whoever keeps the course.
 * A desktop panel (`wide:`) keeps the earlier look: the photo to the edges, darkening to its foot where the name sits in white,
 * and the back button on it; its credit also waits for a tap, then shows under the photo (2026-12-08, user: read as the author). With no photo the banner is the night ground with the 七宝 pattern, in both themes.
 */
export function SheetHero({
  short = false,
  photo,
  title,
  lang,
  eyebrow,
  backLabel,
  onBack,
  actions,
  number = null,
}: {
  /** The course's or stop's number: a round badge before the name on a phone, "1. " on a desktop. */
  number?: number | null;
  /** A phone: a row of next steps right under the name, before the photo (a course's CourseActions). */
  actions?: ReactNode;
  /** Lower, for a sheet whose buttons must be in view at half height. */
  short?: boolean;
  photo: MapPhoto | null;
  title: string;
  lang: "ja" | "en";
  /** A small line under the title: where the course is, or which course a stop belongs to. */
  eyebrow: ReactNode;
  backLabel: string;
  onBack: () => void;
}) {
  const { t } = useLingui();
  const [creditShown, setCreditShown] = useState(false);
  const credit = photo?.credit?.trim() ? photo.credit : null;
  return (
    <div className="flex flex-col">
      {/* The name: first on a phone. On a desktop it is drawn over the photo's foot instead (below, hidden from screen readers),
          and this block stays for them only, so there is always one h1. */}
      {/* pt-2: flush with the top of the sheet's scrolling body, the name's first pixels were cut off with a hairline over them. */}
      <div className="flex items-start gap-3 px-4 pb-3 pt-2 wide:sr-only">
        <div className="min-w-0 flex-1">
          {/* The page's one h1 while a course or stop is chosen (the home header, which has it otherwise, is not drawn then). */}
          {/* One line, cut off with … (2026-12-04, user): the number as a badge, so it takes less room than "1. ". */}
          <h1 lang={lang} className="flex min-w-0 items-center gap-2 text-xl font-bold leading-snug">
            {/* The number is drawn as a badge beside the sheet's drag row (MapScreen); here it is for screen readers. */}
            {number !== null ? <span className="sr-only">{number}. </span> : null}
            <span className="truncate">{title}</span>
          </h1>
          {eyebrow ? <p className="mt-0.5 truncate text-base leading-snug text-muted">{eyebrow}</p> : null}
        </div>
      </div>
      {actions ? <div className="px-4 pb-3 wide:hidden">{actions}</div> : null}
      <div
        className={`pattern-shippo pattern-on-night relative flex flex-col justify-end bg-night ${short ? "aspect-[5/2] wide:aspect-[2/1]" : "aspect-[2/1] wide:aspect-[4/3]"} wide:pt-16`}
      >
        {photo ? <Image src={photo.src} alt="" fill sizes="(min-width: 1024px) 26rem, 100vw" className="object-cover" style={focusStyle(photo.focus)} unoptimized={photo.src.startsWith("https://")} /> : null}
        {photo ? <span className="sr-only">{photo.alt}</span> : null}
        {/* Tapping the photo shows (and hides) its credit: on it on a phone, under it on a desktop. The credit may hold a link, so it is not inside the button. */}
        {credit ? (
          <button
            type="button"
            onClick={() => setCreditShown((on) => !on)}
            aria-pressed={creditShown}
            aria-label={t`写真の出典を表示`}
            className="absolute inset-0 cursor-pointer"
          />
        ) : null}
        {credit && creditShown ? (
          <div className="wide:hidden">
            <CreditBadge credit={credit} />
          </div>
        ) : null}
        {/* A desktop panel: dark under the words, so white reads on any photo; the back button on the photo. */}
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 hidden h-3/4 bg-linear-to-b from-transparent to-black/80 wide:block" />
        <button
          type="button"
          onClick={onBack}
          className="tap-target absolute left-3 top-3 hidden items-center gap-1 rounded-full bg-black/60 py-1 pl-2 pr-4 text-lg font-bold text-white wide:inline-flex"
        >
          <ChevronLeftIcon />
          {backLabel}
        </button>
        <div aria-hidden="true" className="relative hidden px-4 pb-3 text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.7)] wide:block">
          <p lang={lang} className="text-3xl font-bold leading-tight text-white">
            {number !== null ? `${number}. ` : ""}
            {title}
          </p>
          {eyebrow ? <p className="mt-1 text-lg leading-snug">{eyebrow}</p> : null}
        </div>
      </div>
      <div className="hidden wide:block">
        {creditShown ? <CreditCaption credit={credit} className="mx-4 mt-2" /> : null}
      </div>
    </div>
  );
}
