"use client";

import { SITE } from "@/lib/site";
import dynamic from "next/dynamic";
import Link from "next/link";
import { COMPUTER_QUERY, watchQuery } from "@/lib/screen";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { getRouteLine } from "@/lib/navigation/line-client";
import { askCompass } from "@/lib/navigation/compass";
import { loadResume } from "@/lib/navigation/resume";
import { Trans, useLingui } from "@lingui/react/macro";
import { Medal } from "@/components/Medal";
import { LoadingOverlay } from "@/components/LoadingOverlay";
import { StampHere } from "@/components/StampHere";
import { compassPoint, OFF_ROUTE_LOCKED_M, offRouteCardShown, type CompassPoint, type TurnKind } from "@/lib/navigation/geometry";
import { nextMark, type Ahead } from "@/lib/navigation/guide";
import { modelFromMapRoute } from "@/lib/navigation/input";
import { canNavigate, type MapScreenRoute } from "@/lib/map-screen";
import { courseProgress } from "@/lib/navigation/progress";
import { walkTime } from "@/lib/rally-journey";
import { distanceParts } from "@/lib/stamp-flow";
import { say, useNavVoice, voiceIsOn } from "./useNavVoice";
import { ArrivalStrip, EndPrompt, PassedPrompt } from "./NavPrompts";
import { NavElevation } from "./NavElevation";
import { legProfile } from "@/lib/navigation/elevation";
import { NavFarCard } from "./NavFarCard";
import { NavMore, navToolClass } from "./NavMore";
import { useNavigation, type NavStopInfo } from "./NavigationProvider";
import { buttonStyle } from "@/components/button";
import { CloseIcon, PinIcon, PlayIcon, SoundOffIcon, SoundOnIcon, SunIcon } from "@/components/icons";

// The navigation toast: a small card floating at the bottom of the screen while a navigation runs, on every tab (on a
// phone just above the tab bar and the phone's own bar, on a wider screen at the bottom right). Two lines: which way and
// how far, then the stop and a short word on how it is guiding. The page makes room for it (its height is reported to
// the provider and as the CSS variable --nav-toast), so it covers nothing. The sign on the left is the next turn
// (straight when none is near); the way to the stop is an arrow on the visitor's dot on the map.

const primary = buttonStyle("action", "lg", "flex w-full");
const quiet = buttonStyle("secondary", "sm", "flex shrink-0 whitespace-nowrap");

/** A fix older than this is said to be old, with its age. */
const STALE_MS = 30_000;
/** A turn is announced from this far away ("in 120 m, turn left"); further off, the toast gives the direction. */
const TURN_ANNOUNCE_M = 300;
/** The signs as one drawn line, like the app's icons; the left turns are the mirror of these. */
const SIGNS = {
  ahead: "M12 21V4M6 10l6-6 6 6",
  slight: "M9 21v-7a4 4 0 0 1 1.17-2.83L17.5 4M11 4h6.5v6.5",
  turn: "M7 21v-7a4 4 0 0 1 4-4h8M15 6l4 4-4 4",
  sharp: "M7 21V8.5a4 4 0 0 1 6.83-2.83L19 11M19 5v6h-6",
  back: "M17 21V9a5 5 0 0 0-10 0v7M3 12l4 4 4-4",
  stamp: "M12 21s-7-6.5-7-11.5a7 7 0 0 1 14 0C19 14.5 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
};

/** A turn, straight on (null), or the place of a stamp reached. */
type Sign = TurnKind | null | "stamp";

/** The sign of an instruction, in the colour of its words: a line on the paper, with no box behind it. */
function TurnSign({ sign, size }: { sign: Sign; size: string }) {
  const shape = sign === null ? "ahead" : sign === "stamp" ? "stamp" : sign === "u-turn" ? "back" : sign.startsWith("slight") ? "slight" : sign.startsWith("sharp") ? "sharp" : "turn";
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`${size} shrink-0`} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={SIGNS[shape]} transform={sign?.endsWith("left") ? "matrix(-1 0 0 1 24 0)" : undefined} />
    </svg>
  );
}

/** The marks that have a side to turn to; the others get the straight sign and their words. */
const isTurn = (kind: Ahead["kind"]): kind is TurnKind => kind !== "junction" && kind !== "winding" && kind !== "danger";

/**
 * One instruction: a short line saying where, the word to act on, and what comes after it. `large` is the map's banner, read
 * at arm's length while walking; elsewhere it is a small card.
 */
function Instruction({ sign, small, big, then, large }: { sign: Sign; small: ReactNode; big: ReactNode; then: ReactNode; large: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className={`flex min-w-0 items-center ${large ? "gap-4" : "gap-3"}`}>
        <TurnSign sign={sign} size={large ? "size-19" : "size-12"} />
        <div className="min-w-0">
          <p className={`${large ? "text-xl" : "text-base"} font-bold leading-snug tabular-nums`}>{small}</p>
          <p className={`${large ? "text-[2rem]" : "text-xl"} font-bold leading-tight tabular-nums`}>{big}</p>
        </div>
      </div>
      {then ? <p className={`leading-snug tabular-nums ${large ? "border-t border-current/40 pt-2 text-lg" : "text-base"}`}>{then}</p> : null}
    </div>
  );
}

/** For useSyncExternalStore: a fact that never changes during the visit. */
const noChange = () => () => {};

/** Space kept between the toast and what is above it. */
const GAP_PX = 8;

/** Asks the map to put its sheet away and hand the bottom of the screen back to the navigation (MapScreen listens). */
export const NAV_RESUME_EVENT = "ktrg:nav-resume";
/** How long the controls take to slide away before the sheet rises (MapScreen waits this long). */
export const NAV_HANDOFF_MS = 200;

/**
 * Starts navigating a course. The map page does not send the course's path, so it is fetched here first; with none the
 * guidance falls back to the stops only. Returns false when the course has no stamp places to head for.
 */
async function beginNavigation(route: MapScreenRoute, start: ReturnType<typeof useNavigation>["start"]): Promise<boolean> {
  const stampStops = route.stops?.filter((s) => !s.noStamp && s.stampAt) ?? [];
  if (stampStops.length === 0) return false;
  const fetched = route.line === null && route.hasLine ? await getRouteLine(route.id) : null;
  const stops: Record<string, NavStopInfo> = Object.fromEntries(stampStops.map((s) => [s.id, { name: s.name, nameLang: s.nameLang, order: s.order, status: s.stampSource?.status ?? s.status, photo: s.photo ?? route.photo, ...(s.stampSource ? { statusSpotId: s.stampSource.spotId } : {}), ...(s.alsoHere ? { alsoHere: s.alsoHere } : {}) }]));
  start({ routeId: route.id, routeName: route.name, access: route.accessPoints, stops, model: modelFromMapRoute(route, fetched) });
  return true;
}

/**
 * After a reload (the phone dropped the page while another one was on top), a navigation that was running starts again
 * when the map opens. `onResume` lets the map open that course's sheet.
 */
export function NavigationResume({ routes, onResume }: { routes: readonly MapScreenRoute[]; onResume: (routeId: string) => void }) {
  const { session, start } = useNavigation();
  const tried = useRef(false);
  useEffect(() => {
    if (tried.current || session) return;
    tried.current = true;
    const rec = loadResume(window.localStorage, Date.now());
    const route = rec ? routes.find((r) => r.id === rec.routeId && r.status === "ready") : undefined;
    if (!route) return;
    void beginNavigation(route, start).then((began) => began && onResume(route.id));
  }, [routes, session, start, onResume]);
  return null;
}

/** `more` is the sheet's other button: it sits right under this one, above the note, and stands alone when there is nothing to start. */
// Loaded only when asked for: the QR code's own code is not for every visitor.
const PhoneHandoff = dynamic(() => import("./PhoneHandoff").then((m) => m.PhoneHandoff), { ssr: false });
const watchComputer = (onChange: () => void) => watchQuery(COMPUTER_QUERY, onChange);

export function NavigationStart({ route, more, compact, onStarted }: { route: MapScreenRoute; more: ReactNode; /** One small button (the map's minimized bar, 2026-12-04): its class, and no note under it. */ compact?: string; /** Called once the navigation has begun (the course page then opens the map). */ onStarted?: () => void }) {
  const { t, i18n } = useLingui();
  const { session, start, voiceByDefault } = useNavigation();
  const [starting, setStarting] = useState(false);
  const [handing, setHanding] = useState(false);
  // On a computer the button hands the course to the visitor's phone; with a navigation already running here it stays as it is.
  const computer = useSyncExternalStore(watchComputer, () => window.matchMedia(COMPUTER_QUERY).matches, () => false) && !session;
  if (!canNavigate(route)) return more;
  if (session?.routeId === route.id) return more; // the toast already shows it
  const go = () => {
    setStarting(true);
    // Said inside the tap: an iPhone lets a page speak only after a touch, and the voice may be on without one.
    if (voiceIsOn(voiceByDefault)) say(t`ナビを開始します`, i18n.locale);
    // The compass, also inside the tap: an iPhone shows its permission question only then (Android needs none).
    void askCompass();
    void beginNavigation(route, start).then((began) => began && onStarted?.()).finally(() => setStarting(false));
  };
  const handoff = handing ? <PhoneHandoff routeId={route.id} onHere={go} onClose={() => setHanding(false)} /> : null;
  const press = computer ? () => setHanding(true) : go;
  if (compact !== undefined) {
    return (
      <>
        <button type="button" className={compact} disabled={starting} onClick={press}>
          {computer ? null : <PlayIcon size={24} filled />}
          {computer ? t`スマートフォンで開く` : t`ナビ開始`}
        </button>
        {handoff}
      </>
    );
  }
  return (
    <section className="flex flex-col gap-2">
      <button type="button" className={primary} disabled={starting} onClick={press}>
        {starting ? t`ナビを準備中…` : computer ? t`スマートフォンで開く` : session ? t`このコースのナビに切り替え` : t`ナビを開始`}
      </button>
      {handoff}
      {more}
      <p className="text-base leading-snug">{t`コース順に次のスタンプスポットまで案内します。途中からの開始も可能です。`}</p>
    </section>
  );
}

export function NavigationToast() {
  const { t, i18n } = useLingui();
  const { session, stop, markStamped, skipPassed, returnToPassed, walkThisWay, voiceByDefault, setToastPx, setBannerPx, sheetUp, awake, setAwake } = useNavigation();
  // Only offered where the browser can keep the screen on (not on the server: the switch appears after hydration).
  const canStayAwake = useSyncExternalStore(noChange, () => "wakeLock" in navigator, () => false);
  const pathname = usePathname();
  const box = useRef<HTMLElement>(null);
  const banner = useRef<HTMLElement>(null);
  const [now, setNow] = useState(() => Date.now());
  const voice = useNavVoice(session?.snapshot.state ?? null, session?.snapshot.state.targetId ? session.stops[session.snapshot.state.targetId]?.name : undefined, voiceByDefault);
  // The off-the-path card was closed; it stays closed until the visitor is back on the path.
  const [offClosed, setOffClosed] = useState(false);
  const [ending, setEnding] = useState(false);

  // Ticks so the age of an old fix stays true while nothing new arrives.
  useEffect(() => {
    if (!session) return;
    const id = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(id);
  }, [session]);

  // Tell the page how much room to keep free at the bottom.
  const shown = session !== null;
  // Slid away while the map's sheet holds the bottom of the screen: then it takes no room.
  const tucked = sheetUp && pathname === "/map";
  useLayoutEffect(() => {
    const el = box.current;
    const root = document.documentElement;
    if (!shown || !el) return;
    const report = () => {
      const px = tucked ? 0 : el.offsetHeight + GAP_PX;
      setToastPx(px);
      root.style.setProperty("--nav-toast", `${px}px`);
    };
    report();
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => {
      observer.disconnect();
      setToastPx(0);
      root.style.removeProperty("--nav-toast");
    };
    // The map has its own panel: a navigation started on another page swaps the card for it, and that one is measured then.
  }, [shown, tucked, pathname, setToastPx]);

  // The banner at the top of the map: tell the map how far down it reaches, so the sheet never rises under it.
  const bannerShown = shown && pathname === "/map";
  useLayoutEffect(() => {
    const el = banner.current;
    if (!bannerShown || !el) return;
    const report = () => setBannerPx(el.offsetTop + el.offsetHeight + GAP_PX);
    report();
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => {
      observer.disconnect();
      setBannerPx(0);
    };
  }, [bannerShown, setBannerPx]);

  // On the map a running navigation is a mode of its own: the layer pills and the top bar step aside (globals.css).
  const navOnMap = shown && pathname === "/map";
  useEffect(() => {
    document.body.classList.toggle("map-nav-mode", navOnMap);
    return () => document.body.classList.remove("map-nav-mode");
  }, [navOnMap]);

  if (!session) return null;

  const { snapshot: snap, routeName } = session;
  // Just started and no position yet: the screen dims and says so rather than look frozen. A problem (denied, timed out)
  // or a pause takes over with its own message; やめる ends the navigation.
  const finding = snap.lastFixAtMs === null && !snap.problem && !snap.paused ? <LoadingOverlay label={t`現在地を取得中…`} onCancel={stop} /> : null;
  const st = snap.state;
  const target = st.targetId ? session.stops[st.targetId] : undefined;
  const turnWords: Record<Ahead["kind"], string> = {
    "slight-left": t`やや左`,
    left: t`左折`,
    "sharp-left": t`大きく左`,
    "slight-right": t`やや右`,
    right: t`右折`,
    "sharp-right": t`大きく右`,
    "u-turn": t`Uターン`,
    junction: t`分岐点`,
    winding: t`連続カーブ`,
    danger: t`注意`,
  };
  // Which way, relative to where the visitor walks (no line to follow).
  const steerWords: Record<TurnKind | "straight", string> = {
    straight: t`直進`,
    "slight-left": t`やや左`,
    left: t`左`,
    "sharp-left": t`左後ろ`,
    "slight-right": t`やや右`,
    right: t`右`,
    "sharp-right": t`右後ろ`,
    "u-turn": t`後ろ`,
  };
  const compass: Record<CompassPoint, string> = {
    N: t`北`, NE: t`北東`, E: t`東`, SE: t`南東`, S: t`南`, SW: t`南西`, W: t`西`, NW: t`北西`,
  };
  const fmt = new Intl.NumberFormat(i18n.locale === "ja" ? "ja-JP" : "en-US", { maximumFractionDigits: 1 });
  const meters = (m: number) => {
    const d = distanceParts(m);
    const v = fmt.format(d.value);
    return d.unit === "km" ? t`${v}km` : t`${v}m`;
  };
  const distText = st.distanceM !== null ? meters(st.distanceM) : "";
  const ageS = snap.lastFixAtMs !== null ? Math.round((now - snap.lastFixAtMs) / 1000) : null;

  const problem =
    snap.problem === "denied"
      ? t`位置情報が許可されていません。ブラウザの設定でこのサイトの位置情報を許可してください。`
      : snap.problem === "unsupported"
        ? t`この端末・ブラウザは位置情報に対応していません。`
        : snap.problem === "unavailable" || snap.problem === "timeout"
          ? t`現在地を取得できません。空の開けた場所でしばらくお待ちください。`
          : null;

  // Off the course line: say so once (the block appears when the visitor leaves it), with the way back.
  const isFar = snap.position !== null && st.far && st.mode !== "path" && st.targetId !== null;
  const back = !isFar && st.offRoute && st.backM !== null && st.backBearingDeg !== null ? { m: st.backM, deg: st.backBearingDeg } : null;
  // With a walking direction the arrow beside it says which way; a compass word only when there is none.
  const backText = back ? (st.headingDeg !== null ? t`コースまで ${meters(back.m)}` : t`コースまで ${meters(back.m)}（${compass[compassPoint(back.deg)]}）`) : "";
  if (!back && offClosed) setOffClosed(false);
  const offRouteWords = back ? (
    <>
      {/* The arrow points the way back relative to the walking direction when it is known, else relative to north. */}
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-8 shrink-0 text-ink" style={{ transform: `rotate(${back.deg - (st.headingDeg ?? 0)}deg)` }}>
        <path d="M12 3 L19 20 L12 16 L5 20 Z" fill="currentColor" />
      </svg>
      <p className="min-w-0 flex-1 text-lg font-bold leading-snug">
        {t`コースから外れています`}
        <span className="block text-base font-normal tabular-nums">{backText}</span>
      </p>
    </>
  ) : null;
  const offRouteBlock = back ? (
    <div role="alert" className="flex items-center gap-3 border-l-4 border-caution pl-3">
      {offRouteWords}
    </div>
  ) : null;
  // On the map it is a card at the bottom of the screen, above the controls. Far from the course it cannot be closed.
  const offRouteCard =
    back && offRouteCardShown(back.m, offClosed) ? (
      <div role="alert" className="flex items-center gap-3 rounded-lg border-l-4 border-caution bg-surface py-2 pl-3 pr-2">
        {offRouteWords}
        {back.m <= OFF_ROUTE_LOCKED_M ? (
          <button type="button" onClick={() => setOffClosed(true)} aria-label={t`閉じる`} className="tap-target inline-flex shrink-0 items-center justify-center rounded-full text-ink hover:bg-paper">
            <CloseIcon />
          </button>
        ) : null}
      </div>
    ) : null;

  // At most one short note under the two lines, the most useful one first.
  const note = snap.paused
    ? t`バックグラウンド中は位置情報の取得を一時停止しています。`
    : problem && snap.position !== null
      ? problem
      : ageS !== null && ageS * 1000 > STALE_MS
        ? t`現在地は${ageS}秒前の情報です。`
        : !snap.stampsKnown
          ? t`スタンプの履歴を読み込めませんでした。`
          : null;

  const targetAt = st.targetId ? session.model.stops.findIndex((s) => s.id === st.targetId) : -1;
  const targetAlongM = targetAt >= 0 ? (session.model.stopAlongM[targetAt] ?? null) : null;
  const canStamp = Boolean(st.inRadius && st.targetId && target);
  const passed = snap.passedId ? session.stops[snap.passedId] : undefined;
  // At a stamp place the strip itself turns into the arrival (N2-4): no card over the map.
  const arrived = canStamp && !passed;
  const onMap = pathname === "/map";

  // Far from the course, with no walking path chosen: how to get there, not a distance and direction that mean nothing.
  const far = isFar;
  let main;
  if (far) {
    main = onMap ? <NavFarCard /> : <p className="text-base font-bold leading-snug">{t`このコースは現在地から離れています。電車やバスなどで向かってください。`}</p>;
  } else if (problem && snap.position === null) {
    main = <p className="text-base font-bold leading-snug">{problem}</p>;
  } else if (snap.position === null) {
    main = <p className="text-base">{st.ignoredFixes > 0 ? t`GPSの精度が低い状態です。空の開けた場所へ移動してからもう一度お試しください。` : t`現在地を取得中…`}</p>;
  } else if (!st.targetId || !target) {
    main = <p className="text-base font-bold leading-snug">{t`このコースのスタンプはすべて獲得済みです。`}</p>;
  } else {
    const direction = st.bearingDeg !== null ? compass[compassPoint(st.bearingDeg)] : "";
    const turn = st.turn && st.turn.inM <= TURN_ANNOUNCE_M ? st.turn : null;
    const steer = !turn && st.mode === "straight" ? st.steer : null;
    const onWay = st.mode === "line" || st.mode === "path";
    const name = <span lang={target.nameLang}>{target.name}</span>;
    // What follows the turn: the next thing to act on, or the stop itself. Only along the course line, where it is known.
    const after = turn?.atM !== undefined && targetAlongM !== null ? nextMark(session.model.marks ?? [], turn.atM, targetAlongM) : null;
    const ahead = !turn && st.turn ? st.turn : null; // still too far to act on
    const say: { sign: Sign; small: ReactNode; big: ReactNode; then: ReactNode } = arrived
      ? {
          sign: "stamp",
          small: name,
          big: t`到着しました`,
          then: t`スタンプ獲得後、次のスポットへ案内します`,
        }
      : st.wrongWay
        ? { sign: "u-turn", small: t`進行方向が逆です`, big: t`引き返す`, then: <Trans>{name}は反対方向です</Trans> }
        : turn
          ? {
              sign: isTurn(turn.kind) ? turn.kind : null,
              // Within a few metres the turn is "now".
              small: turn.inM < 15 ? t`すぐ` : t`${meters(turn.inM)}先`,
              big: turnWords[turn.kind],
              // At a junction the editor's own words matter more than what follows it.
              then: turn.name ? <b>{turn.name}</b> : turn.atM === undefined ? null : !after ? <Trans>その先、{name}まで道なりです</Trans> : after.inM <= TURN_ANNOUNCE_M ? t`その先、${meters(after.inM)}で${turnWords[after.kind]}` : t`その先は道なりです`,
            }
          : onWay
            ? {
                sign: null,
                small: st.mode === "path" ? t`コース外・迂回ルート` : <Trans>{name}まで</Trans>,
                big: t`道なりに進む`,
                then: ahead ? t`次は${meters(ahead.inM)}先で${turnWords[ahead.kind]}` : null,
              }
            : {
                sign: steer && steer !== "straight" ? steer : null,
                small: t`コース外・直線案内`,
                // Words a walker can use: left, right. A compass word only when nothing better is known.
                big: steer ? `${steerWords[steer]} ${distText}` : direction ? t`${direction} ${distText}` : distText,
                then: null,
              };
    // Elsewhere there is no panel below to name the stop, so the card says it itself.
    main = onMap ? (
      <Instruction {...say} then={tucked ? null : say.then} large={!tucked} />
    ) : (
      <Instruction
        {...say}
        then={
          arrived ? null : (
            <>
              <span className="sr-only">{t`次のスポット`} </span>
              {distText} · {name}
            </>
          )
        }
        large={false}
      />
    );
  }

  // Where the course stands: places done, time to the next one, and what is left (only numbers that can be true).
  const progress = courseProgress(session.model, st, snap.stamped);
  // The same words as the course stats (RouteStats), so a whole hour reads 「3時間」.
  const mins = (m: number) => {
    const { hours, minutes } = walkTime(m);
    return hours > 0 && minutes > 0 ? t`${hours}時間${minutes}分` : hours > 0 ? t`${hours}時間` : t`${minutes}分`;
  };
  // The clock time of the arrival, in Japan's time like every date here. `now` ticks, so it stays true while standing still.
  const arrival = progress.toNextMin === null ? null : new Intl.DateTimeFormat(i18n.locale === "ja" ? "ja-JP" : "en-US", { hour: "numeric", minute: "2-digit", timeZone: SITE.timeZone }).format(now + progress.toNextMin * 60_000);
  const left = progress.leftM !== null && progress.leftMin !== null ? t`残り ${meters(progress.leftM)}（${mins(progress.leftMin)}）` : null;
  // The walk at a glance: the time in the heading type, and the stamps as the course's medal, the app's own way of showing them.
  const progressLine = (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        {progress.toNextMin !== null ? <p className="font-serif text-2xl font-bold leading-tight text-accent tabular-nums">{t`次まで ${mins(progress.toNextMin)}`}</p> : null}
        <p className="text-base leading-snug tabular-nums">{[arrival ? t`${arrival}ごろ着` : null, left].filter(Boolean).join(" · ")}</p>
      </div>
      <p className="flex shrink-0 items-center gap-1.5 text-lg font-bold tabular-nums">
        <span className="sr-only">{t`スタンプ ${progress.done} / ${progress.total}`}</span>
        <Medal number={progress.done} done={progress.total > 0 && progress.done >= progress.total} stamped={progress.done} total={progress.total} className="h-14 w-auto" />
        <span aria-hidden="true">/ {progress.total}</span>
      </p>
    </div>
  );

  // The next stop as the map numbers it, and how far: the only figures a walker needs at a glance.
  const nextStop = target ? (
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="grid size-13 shrink-0 place-items-center rounded-full bg-brand-strong text-2xl font-bold text-on-brand-strong tabular-nums">
        {target.order ?? <PinIcon />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xl font-bold leading-snug">
          <span className="sr-only">{t`次のスポット`} </span>
          <span lang={target.nameLang}>{target.name}</span>
        </p>
        {distText ? <p className="text-lg leading-snug tabular-nums">{progress.toNextMin === null ? t`残り${distText}` : t`残り${distText}・約${mins(progress.toNextMin)}`}</p> : null}
      </div>
    </div>
  ) : null;

  // The climb to the next stop, when the course line carries elevations and the visitor is on it.
  const profile = st.mode === "line" && st.alongM !== null && targetAlongM !== null ? legProfile(session.model.line, session.model.cum, st.alongM, targetAlongM) : null;

  // Walking the other way on purpose is fine: one tap and the course is followed in that direction.
  const otherWay = st.wrongWay && st.otherWay ? (
    <button type="button" onClick={walkThisWay} className={buttonStyle("secondary", "md", "flex w-full")}>
      {t`この方向に進む`}
    </button>
  ) : null;

  const stampButton = (aside?: ReactNode) =>
    st.targetId && target && canStamp ? (
      <StampHere
        aside={aside}
        spotId={st.targetId}
        statusSpotId={target.statusSpotId}
        status={target.status}
        alsoHere={target.alsoHere}
        alreadyStamped={false}
        loginHref={`/login?next=${encodeURIComponent(pathname)}`}
        inSheet
        progress={snap.stampsKnown ? { rallyName: routeName, place: target.name, before: Object.keys(session.stops).filter((id) => snap.stamped.has(id)).length, total: Object.keys(session.stops).length } : undefined}
        onStamped={(alsoIds) => markStamped(st.targetId!, alsoIds)}
      />
    ) : null;

  const arrivalStrip = arrived && target ? <ArrivalStrip key={st.targetId} name={target.name} nameLang={target.nameLang} photo={target.photo} /> : null;
  const prompts = passed ? <PassedPrompt key={snap.passedId} name={passed.name} nameLang={passed.nameLang} onGoOn={skipPassed} onGoBack={returnToPassed} /> : null;

  const endPrompt = ending ? (
    <EndPrompt
      onKeep={() => setEnding(false)}
      onEnd={() => {
        setEnding(false);
        stop();
      }}
    />
  ) : null;

  // On the map: the instruction on a banner at the top, and at the bottom the stamp button (when in range) and the exit.
  if (onMap) {
    // The wrong way is the one instruction that must not be missed: the banner turns dark.
    const alarm = st.wrongWay && !arrived && !far;
    return (
      <>
        {prompts}
        {endPrompt}
        {finding}
        {/* Phone: the top of the screen itself, from the status bar down (a solid box there keeps iOS from blurring it). Beside a sidebar: right of the course panel, clear of the map's buttons. On a tablet: centred, but left of the メニュー button. */}
        <section ref={banner} aria-label={t`ナビ中：${routeName}`} className={`fixed inset-x-0 top-0 z-30 flex max-h-[70dvh] flex-col gap-1 overflow-y-auto rounded-b-2xl border-b border-line/30 px-4 pb-3 pt-[calc(0.75rem+var(--top-clear))] shadow-lg md:inset-x-auto md:left-[min(50%-14rem,100%-39.5rem)] md:top-[calc(0.5rem+var(--top-clear))] md:w-[28rem] wide:left-[calc(var(--rail)+var(--map-panel)+0.75rem)] wide:w-[min(28rem,calc(100vw-var(--rail)-var(--map-panel)-5.5rem))] md:rounded-lg md:border-b-0 md:pt-3 md:shadow-2xl md:ring-1 md:ring-line/30 ${alarm ? "bg-ink text-paper" : "bg-paper"}`}>
          {main}
          {tucked ? (
            <button type="button" onClick={() => window.dispatchEvent(new Event(NAV_RESUME_EVENT))} className={buttonStyle(alarm ? "secondary" : "primary", "md", "mt-1 flex w-full")}>
              {t`ナビに戻る`}
            </button>
          ) : null}
          {note ? <p className="text-base leading-snug">{note}</p> : null}
        </section>
        <section
          ref={box}
          aria-label={t`ナビの操作`}
          inert={tucked}
          aria-hidden={tucked || undefined}
          // Away first, then the sheet rises (MapScreen waits NAV_HANDOFF_MS); back only after the sheet has gone down (the delay).
          // Above the tab bar's top edge when it shows (--tabbar-room + --bar-inset, globals.css): the map's overview keeps the
          // tabs. With no tab bar it reaches the bottom and pads for the system bar itself (the inset minus what the bar took).
          className={`fixed inset-x-0 bottom-[calc(var(--tabbar-room)+var(--bar-inset))] z-30 transition duration-200 ease-out motion-reduce:transition-none md:inset-x-auto md:bottom-6 md:right-6 md:w-[24rem] wide:w-[min(24rem,calc(100vw-var(--rail)-var(--map-panel)-2.25rem))] ${tucked ? "pointer-events-none translate-y-[calc(100%+2rem)] opacity-0" : "translate-y-0 opacity-100 delay-200"}`}
        >
          {/* Its own box: the pattern's class sets `position` and would undo the `fixed` above. */}
          <div className="pattern-shippo flex flex-col gap-3 rounded-t-2xl border-t border-line/30 bg-paper px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px)-var(--bar-inset))] pt-3 shadow-[0_-4px_24px_rgb(0_0_0/0.28)] md:rounded-lg md:pb-3">
          {offRouteCard}
          {far ? null : (arrivalStrip ?? nextStop)}
          {far ? null : otherWay}
          {far ? null : stampButton()}
          {far ? (
            <button type="button" onClick={() => setEnding(true)} className={buttonStyle("secondary", "md", "flex w-full")}>
              {t`ナビを終了`}
            </button>
          ) : (
            <div className="flex gap-2">
              {voice.supported ? (
                <button type="button" role="switch" aria-checked={voice.on} onClick={voice.toggle} className={navToolClass(voice.on)}>
                  {voice.on ? <SoundOnIcon /> : <SoundOffIcon />}
                  {voice.on ? t`音声 オン` : t`音声 オフ`}
                </button>
              ) : null}
              {canStayAwake ? (
                <button type="button" role="switch" aria-checked={awake} title={t`画面を常時点灯する（バッテリー消費が増えます）`} onClick={() => setAwake(!awake)} className={navToolClass(awake)}>
                  <SunIcon />
                  {awake ? t`常時点灯` : t`自動消灯`}
                </button>
              ) : null}
              <NavMore onEnd={() => setEnding(true)}>
                {progressLine}
                {profile ? <NavElevation profile={profile} /> : null}
                {voice.supported && voice.on && !voice.canVibrate ? <p className="text-base text-muted">{t`この端末はバイブレーションに対応していません。`}</p> : null}
              </NavMore>
            </div>
          )}
          </div>
        </section>
      </>
    );
  }

  return (
    <section
      ref={box}
      aria-live="polite"
      aria-label={t`ナビ中：${routeName}`}
      className="fixed inset-x-3 bottom-[calc(max(0.75rem,var(--tabbar-room))+env(safe-area-inset-bottom))] z-30 flex max-h-[50dvh] transition-[bottom] duration-200 motion-reduce:transition-none flex-col gap-2 overflow-y-auto rounded-lg bg-paper px-3 py-2 shadow-2xl ring-1 ring-line/30 md:inset-x-auto md:bottom-6 md:right-6 md:w-[24rem]"
    >
      {finding}
      {/* The direction and distance come first; with large text the two buttons drop to their own row instead of cutting it short. */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-[12rem] flex-1">{main}</div>
        <div className="ml-auto flex gap-2">
          {pathname === "/map" ? null : (
            <Link href="/map" className={quiet}>
              {t`地図`}
            </Link>
          )}
          <button type="button" className={quiet} onClick={() => setEnding(true)} aria-label={t`ナビを終了`}>
            {t`終了`}
          </button>
        </div>
      </div>
      {offRouteBlock}
      {otherWay}
      {note ? <p className="text-base leading-snug">{note}</p> : null}
      {arrivalStrip}
      {stampButton()}
      {prompts}
      {endPrompt}
    </section>
  );
}
