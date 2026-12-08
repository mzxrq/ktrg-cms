// Small pure rules of the landing story (docs/landing-story-design.md). No React, no DOM, so they are unit-tested.

/** How far through the range [top, bottom] a scroll position is, 0 to 1. An empty or backwards range is 0. */
export function progressOf(scrollY: number, top: number, bottom: number): number {
  if (!Number.isFinite(scrollY) || !(bottom > top)) return 0;
  return Math.min(1, Math.max(0, (scrollY - top) / (bottom - top)));
}

/**
 * The courses the home page shows: published ones first in course order, then, when fewer than `max` are published,
 * unpublished ones (準備中) in course order. The input is left as it is.
 */
export function previewRoutes<T extends { status: string; order: number }>(routes: readonly T[], max = 5): T[] {
  const soon = (r: T) => Number(r.status === "soon");
  return [...routes].sort((a, b) => soon(a) - soon(b) || a.order - b.order).slice(0, Math.max(0, max));
}

/** One row of the home page's line diagram: a published course, or a run of courses not ready folded to its two ends. */
export type LineRow<T> = { kind: "ready"; route: T } | { kind: "soon"; first: T; last: T };

/**
 * The line diagram's rows, in course order: each published ("ready") course is a row; consecutive courses not ready fold
 * into one row holding the first and the last of the run (the same course twice for a run of one).
 */
export function lineRows<T extends { status: string; order: number }>(routes: readonly T[]): LineRow<T>[] {
  const rows: LineRow<T>[] = [];
  for (const route of [...routes].sort((a, b) => a.order - b.order)) {
    const prev = rows[rows.length - 1];
    if (route.status === "ready") rows.push({ kind: "ready", route });
    else if (prev?.kind === "soon") prev.last = route;
    else rows.push({ kind: "soon", first: route, last: route });
  }
  return rows;
}

export const INSTALL_NUDGE_AFTER_SECONDS = 180;
export const INSTALL_NUDGE_QUIET_DAYS = 30;

/**
 * Whether the small "add to home screen" bar shows: on a phone that has not installed the app, from the second visit or
 * after three minutes, never on the map, inside another app's browser, over a dialog, over stamping or navigation or while someone is typing, and not
 * for 30 days after it was dismissed.
 */
export function installNudgeShows(s: {
  phone: boolean;
  installed: boolean;
  inAppBrowser: boolean;
  onMap: boolean;
  visits: number;
  seconds: number;
  dismissedDaysAgo: number | null;
  dialogOpen: boolean;
  inputFocused: boolean;
  /** A place where the bar would cover stamping or navigation: a stop page, the stamp outbox, the navigation toast. */
  blocked: boolean;
}): boolean {
  if (!s.phone || s.installed || s.inAppBrowser || s.onMap || s.dialogOpen || s.inputFocused || s.blocked) return false;
  if (s.dismissedDaysAgo !== null && s.dismissedDaysAgo < INSTALL_NUDGE_QUIET_DAYS) return false;
  return s.visits >= 2 || s.seconds >= INSTALL_NUDGE_AFTER_SECONDS;
}

/** The "scroll" cue at the bottom of the first screen shows until the visitor has scrolled this far (px). */
export const CUE_GONE_AFTER_PX = 40;
export const cueVisible = (scrollY: number): boolean => scrollY < CUE_GONE_AFTER_PX;
