"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";
import { nextSnap, sheetHeightPx, snapAfterDrag, sheetSnaps, type SheetSnap } from "@/lib/map-screen";
import { ChevronDownIcon, ChevronUpIcon, PanelIcon } from "@/components/icons";

/** How long the sheet takes to move between heights, and to slide in or out. */
const SLIDE_MS = 240;

/**
 * The bottom sheet of the home map (WBS 3.2.10). It rests at three heights, so the map stays in view while the
 * visitor reads: a low one (peek), about half the screen, and nearly all of it. Pull the handle, flick it, tap
 * it, or use the arrow keys. The page behind does not scroll; the sheet's own content does.
 *
 * `header` stays at the top of the sheet; `children` scroll under it. `available` is the room the sheet may use
 * (the map's height minus the tab bar), measured by the parent.
 */
export function MapSheet({
  panel = false,
  folded = false,
  onFold,
  rail,
  snap,
  onSnap,
  available,
  belowBanner = false,
  tabPx,
  header,
  contentKey,
  topStart,
  topEnd,
  children,
}: {
  /** A phone: beside the drag row, at its left and right (the number; the bookmark and ✕), so the name has the full width. */
  topStart?: ReactNode;
  topEnd?: ReactNode;
  /** A desktop: not a bottom sheet to pull, but a panel floating at the left of the map. */
  panel?: boolean;
  /** The panel folded to a narrow rail, which shows `rail` in place of the content. */
  folded?: boolean;
  onFold?: () => void;
  rail?: ReactNode;
  snap: SheetSnap;
  onSnap: (snap: SheetSnap) => void;
  available: number;
  /** A navigation banner is above the sheet, so even at its highest it never reaches the top of the screen. */
  belowBanner?: boolean;
  /** The room the floating tab bar takes at the bottom: the sheet reaches the screen's edge under it. */
  tabPx: number;
  /** Null when the content brings its own top (a course's banner), which then scrolls with the rest. */
  header: ReactNode | null;
  /** Changes when the sheet shows something else (another course or place): it starts from its top again. */
  contentKey: string;
  children: ReactNode;
}) {
  const { t } = useLingui();
  const [dragPx, setDragPx] = useState<number | null>(null);
  const drag = useRef<{ startY: number; startHeight: number; lastY: number; lastT: number; velocity: number } | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const restingPx = sheetHeightPx(snap, available);

  // A new resting place, or other content, starts from the top again.
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [snap, contentKey]);

  function down(e: PointerEvent<HTMLElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startY: e.clientY, startHeight: restingPx, lastY: e.clientY, lastT: e.timeStamp, velocity: 0 };
    setDragPx(restingPx);
  }
  function move(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d) return;
    const dt = Math.max(1, e.timeStamp - d.lastT);
    // Pixels per second, positive when the finger moves up (the sheet grows).
    d.velocity = (-(e.clientY - d.lastY) / dt) * 1000;
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    const max = sheetHeightPx("full", available);
    // Down to nothing: let go near the bottom and the sheet hides (snapAfterDrag).
    setDragPx(Math.min(max, Math.max(0, d.startHeight + (d.startY - e.clientY))));
  }
  function up(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const moved = Math.abs(d.startY - e.clientY);
    const final = dragPx ?? restingPx;
    setDragPx(null);
    // The sheet changes under the finger (at its top it covers the site's bar, and it uncovers it when it shrinks), and the
    // click that follows a touch is sent to whatever is under the finger by then: the logo, which opens the home page.
    // That one click is dropped.
    const drop = (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    window.addEventListener("click", drop, { capture: true, once: true });
    window.setTimeout(() => window.removeEventListener("click", drop, { capture: true }), 500);
    // Hardly moved: it was a tap on the handle.
    if (moved < 6) onSnap(nextSnap(snap));
    else onSnap(snapAfterDrag(final, d.velocity, available, snap));
  }
  function key(e: KeyboardEvent<HTMLElement>) {
    const index = sheetSnaps.indexOf(snap);
    if (e.key === "ArrowUp") onSnap(sheetSnaps[Math.min(sheetSnaps.length - 1, index + 1)] as SheetSnap);
    else if (e.key === "ArrowDown") onSnap(sheetSnaps[Math.max(0, index - 1)] as SheetSnap);
    else return;
    e.preventDefault();
  }

  // `height` is the part above the tab bar; the sheet itself is that much taller, so it runs under the bar.
  const height = dragPx ?? restingPx;
  // At its top the sheet runs under the phone's status bar / camera island: its first row starts below it, so the handle
  // (and the back button under it) can still be reached.
  const atTop = !panel && !belowBanner && height >= sheetHeightPx("full", available) - 1;
  // The handle says in words what a tap does (a thin grey bar alone is not understood by everyone).
  const tapLabel = snap === "full" ? t`地図を見る` : snap === "half" ? t`さらに広げる` : t`広げる`;
  // Hidden (and not being pulled): after sliding down, nothing is drawn; the map screen shows its minimized bar (a course) or,
  // during a navigation, a button to bring it back.
  // Coming back it slides up from the bottom instead of appearing at once, so it reads as one thing replacing another
  // (during a navigation: the controls go first, then the sheet rises).
  const hidden = !panel && snap === "hidden" && dragPx === null;
  const [mounted, setMounted] = useState(!hidden);
  const [raised, setRaised] = useState(!hidden);
  // The height it had when last shown, kept while it slides away (its own resting height when hidden is none).
  const [lastPx, setLastPx] = useState(height);
  if (!hidden && !mounted) setMounted(true);
  if (hidden && raised) setRaised(false);
  if (!hidden && lastPx !== height) setLastPx(height);
  useEffect(() => {
    if (!hidden && mounted && !raised) {
      // Two frames: the first draws it below the screen, the second starts the slide.
      let id = requestAnimationFrame(() => (id = requestAnimationFrame(() => setRaised(true))));
      return () => cancelAnimationFrame(id);
    }
    if (hidden && mounted) {
      const id = window.setTimeout(() => setMounted(false), SLIDE_MS);
      return () => window.clearTimeout(id);
    }
  }, [hidden, mounted, raised]);
  if (!panel && !mounted) return null;

  return (
    <section
      aria-label={t`詳細情報`}
      data-map-panel={panel ? (folded ? "folded" : "open") : undefined}
      className={
        panel
          ? `absolute bottom-3 left-3 top-3 z-[5] flex flex-col overflow-hidden rounded-lg bg-paper shadow-[0_4px_24px_rgb(0_0_0/0.28)] transition-[width] motion-reduce:transition-none ${folded ? "w-[4.5rem]" : "w-[26rem] [@media(max-height:600px)]:w-[20rem]"}`
          : "absolute inset-x-0 bottom-0 z-[5] flex flex-col overflow-hidden rounded-t-3xl bg-paper shadow-[0_-4px_24px_rgb(0_0_0/0.28)] motion-reduce:transition-none"
      }
      inert={!panel && hidden}
      style={
        panel
          ? undefined
          : ({
              height: (hidden ? lastPx : height) + tabPx,
              paddingTop: atTop ? "var(--top-clear)" : undefined,
              "--sheet-top": atTop ? "var(--top-clear)" : "0px",
              transform: raised ? "translateY(0)" : "translateY(100%)",
              transition: dragPx === null ? `height ${SLIDE_MS}ms ease-out, transform ${SLIDE_MS}ms ease-out` : "none",
            } as CSSProperties)
      }
    >
      {panel ? (
        <button
          type="button"
          onClick={onFold}
          aria-expanded={!folded}
          aria-label={folded ? t`開く` : t`折りたたむ`}
          title={folded ? t`開く` : t`折りたたむ`}
          className={`tap-target z-10 inline-flex items-center justify-center rounded-full border border-ink bg-paper text-ink hover:bg-surface ${folded ? "mx-auto mt-3 shrink-0" : "absolute right-3 top-3"}`}
        >
          <PanelIcon />
        </button>
      ) : null}
      {folded ? rail : null}
      <div className={folded ? "hidden" : "contents"}>
      {/* The slots are beside the drag row, not in it: a tap on them must not start a drag, and a slider has no buttons. */}
      <div className={`relative shrink-0 ${panel ? "hidden" : ""}`}>
      {topStart ? <div className="absolute left-4 top-1/2 z-10 -translate-y-1/2">{topStart}</div> : null}
      <div
        role="slider"
        tabIndex={0}
        aria-label={t`シートの高さ（上下の矢印キーで調整できます）`}
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={sheetSnaps.length - 1}
        aria-valuenow={sheetSnaps.indexOf(snap)}
        aria-valuetext={snap === "hidden" ? t`非表示` : snap === "peek" ? t`最小` : snap === "half" ? t`半分` : t`最大`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
        // No grey grip line (2026-12-04, user): the worded button already says the sheet can grow. Always above the content,
        // which now starts with the name, not a photo.
        className={`min-h-14 shrink-0 cursor-grab touch-none flex-col justify-center items-center rounded-t-3xl pt-2 pb-1 active:cursor-grabbing ${panel ? "hidden" : "flex"}`}
      >
        <span className={`inline-flex items-center rounded-full bg-surface py-1 text-base font-bold text-ink ${topStart || topEnd ? "gap-1.5 px-3" : "gap-2 px-4"}`}>
          {snap === "full" ? <ChevronDownIcon size={20} /> : <ChevronUpIcon size={20} />}
          {tapLabel}
        </span>
      </div>
      {topEnd ? <div className="absolute right-4 top-1/2 z-10 flex -translate-y-1/2">{topEnd}</div> : null}
      </div>
      {header ? <div className={`shrink-0 px-4 pb-2 ${panel ? "pr-16 pt-5" : ""}`}>{header}</div> : null}
      <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain" style={{ paddingBottom: tabPx + 24 }}>
        {children}
      </div>
      </div>
    </section>
  );
}
