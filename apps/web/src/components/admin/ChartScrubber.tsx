"use client";

import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

// The one way an admin day chart answers "what was this day?": point at it, tap or drag on a phone, or arrow to it, and a
// dashed line and a box show its values. The chart itself (`children`, an SVG) can be drawn on the server; only the points
// come in as data. Same handling as ElevationChart: pointer events, a keyboard slider, pan-y so a vertical swipe scrolls.

export interface ScrubPoint {
  /** Where the point sits, 0 to 100 from the left. */
  at: number;
  title: string;
  rows: { label: string; color: string; value: string }[];
}

export function ChartScrubber({ label, points, className, children }: { label: string; points: ScrubPoint[]; className?: string; children: ReactNode }) {
  const { t } = useLingui();
  const [index, setIndex] = useState<number | null>(null);
  const nearest = (x: number) => points.reduce((best, p, i) => (Math.abs(p.at - x) < Math.abs(points[best]!.at - x) ? i : best), 0);
  const at = (e: PointerEvent<HTMLDivElement>) => {
    if (points.length === 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    setIndex(nearest(((e.clientX - r.left) / r.width) * 100));
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const cur = index ?? -1;
    const next = e.key === "ArrowRight" ? cur + 1 : e.key === "ArrowLeft" ? cur - 1 : e.key === "Home" ? 0 : e.key === "End" ? points.length - 1 : null;
    if (e.key === "Escape") setIndex(null);
    if (next === null || points.length === 0) return;
    e.preventDefault();
    setIndex(Math.min(points.length - 1, Math.max(0, next)));
  };
  const p = index === null ? null : points[index];
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={t`${label}。左右の矢印キーで日を移動できます。`}
      aria-valuemin={1}
      aria-valuemax={points.length}
      aria-valuenow={index === null ? undefined : index + 1}
      aria-valuetext={p ? `${p.title}: ${p.rows.map((r) => `${r.label} ${r.value}`).join(" / ")}` : undefined}
      onPointerDown={at}
      onPointerMove={at}
      onPointerLeave={() => setIndex(null)}
      onPointerCancel={() => setIndex(null)}
      onKeyDown={key}
      onBlur={() => setIndex(null)}
      style={{ touchAction: "pan-y" }}
      className={`relative min-w-0 flex-1 cursor-crosshair outline-offset-4 ${className ?? ""}`}
    >
      {children}
      {p ? (
        <>
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 border-l-2 border-dashed border-ink/60 print:hidden" style={{ left: `${p.at}%` }} />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1 flex flex-col gap-0.5 whitespace-nowrap rounded-lg bg-ink px-3 py-2 text-base tabular-nums text-paper print:hidden"
            style={{ left: `${Math.min(85, Math.max(15, p.at))}%`, transform: "translateX(-50%)" }}
          >
            <span className="font-bold">{p.title}</span>
            {p.rows.map((r) => (
              <span key={r.label} className="flex items-center gap-1.5">
                <span className="inline-block size-3 rounded-sm" style={{ background: r.color }} />
                {r.label} {r.value}
              </span>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
