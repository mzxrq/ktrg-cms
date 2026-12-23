// How far along a course the visitor is, and what is left, as pure functions over the navigation model and state.
// No React, no browser, no network, and no coordinates: only distances and counts.

import { minutesBetween, WALK_M_PER_MIN } from "./guide";
import type { NavModel, NavState } from "./session";
import { offersNoStamp } from "@/lib/spot-status";

export interface NavProgress {
  /** Stamp places on the course. */
  total: number;
  /** Stamped, or closed (a closed place counts as done for completion, CLAUDE.md). */
  done: number;
  /** Metres to the target, the way the visitor is guided; null before a fix. */
  toNextM: number | null;
  toNextMin: number | null;
  /** Metres along the course line to cover every place still to stamp, from where the visitor is on it; null when the
   *  visitor is off the line, or a place left cannot be placed on it, so a wrong number is never shown. */
  leftM: number | null;
  leftMin: number | null;
}

/** Whole minutes, at least one. */
const whole = (min: number) => Math.max(1, Math.ceil(min - 1e-6));

export function courseProgress(model: NavModel, state: NavState, stamped: ReadonlySet<string>): NavProgress {
  const left: (number | null)[] = [];
  let done = 0;
  model.stops.forEach((s, i) => {
    if (stamped.has(s.id) || offersNoStamp(s.status)) done++;
    else left.push(model.stopAlongM[i] ?? null);
  });

  const between = (fromM: number, toM: number) => minutesBetween(model.cum, model.minutes, fromM, toM);
  const targetM = model.stopAlongM[model.stops.findIndex((s) => s.id === state.targetId)] ?? null;
  // Along the course: its climb and its ferries count. On a path or straight to the stop only the distance is known.
  const toNext = state.distanceM === null ? null : state.mode === "line" && state.alongM !== null && targetM !== null ? between(state.alongM, targetM) : state.distanceM / WALK_M_PER_MIN;

  let leftM: number | null = null;
  let leftMin: number | null = null;
  if (state.alongM !== null && left.length > 0 && left.every((a): a is number => a !== null)) {
    const lo = Math.min(...(left as number[]));
    const hi = Math.max(...(left as number[]));
    // From the visitor to the nearer end of what is left, then across it.
    const [near, end] = Math.abs(state.alongM - lo) <= Math.abs(state.alongM - hi) ? [lo, hi] : [hi, lo];
    leftM = hi - lo + Math.abs(state.alongM - near);
    leftMin = between(state.alongM, near) + between(near, end);
  }

  return {
    total: model.stops.length,
    done,
    toNextM: state.distanceM,
    toNextMin: toNext === null ? null : whole(toNext),
    leftM,
    leftMin: leftMin === null ? null : whole(leftMin),
  };
}
