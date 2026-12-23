"use client";

import type { MapPhoto } from "@/lib/map-screen";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createNavigationController, type NavigationController, type NavSnapshot } from "@/lib/navigation/controller";
import { requestPath, type PathAnswer } from "@/lib/navigation/path-client";
import { fetchStatuses } from "@/lib/navigation/status-client";
import type { AccessPoint } from "@/lib/access-points";
import type { NavModel } from "@/lib/navigation/session";
import { clearResume, saveResume } from "@/lib/navigation/resume";
import { simOptions, simulatedGeo } from "@/lib/navigation/replay";
import { fetchMyStamps } from "@/lib/stamp-client";
import { getOutbox } from "@/lib/stamp-outbox";

// The navigation session lives here, in the participant layout, so it keeps running while the visitor moves between
// the app's tabs (Home, Map, Routes, Stamps): layouts are not remounted on navigation. A hidden browser tab or a locked
// screen pauses the GPS and resumes it on return (position-watcher.ts). Only the map page starts and shows it.

export interface NavSession {
  routeId: string;
  routeName: string;
  /** How to get to the course, for the far-from-the-course card. */
  access: readonly AccessPoint[];
  /** Stop id -> its name in the visitor's language and its status, for the panel and the stamp button. */
  stops: Readonly<Record<string, NavStopInfo>>;
  /** The course as the guidance sees it, for the progress and time left. */
  model: NavModel;
  snapshot: NavSnapshot;
}

export interface NavStopInfo {
  name: string;
  nameLang: "ja" | "en";
  /** Its number on the map; null for a side trip. */
  order: number | null;
  status: "open" | "caution" | "closed" | "info";
  /** Shown in the arrival strip (ArrivalStrip). */
  photo: MapPhoto | null;
  /** The spot polled for its status (stampStatusSource): itself, or its 遥拝 / closure waypoint. */
  statusSpotId?: string;
  /** The other places one press here also stamps, asked about first. */
  alsoHere?: { nameJa: string; nameEn: string | null }[];
}

interface NavigationApi {
  session: NavSession | null;
  start(input: { routeId: string; routeName: string; access: readonly AccessPoint[]; stops: Record<string, NavStopInfo>; model: NavModel }): void;
  stop(): void;
  /** After a successful stamp: head for the next nearest stop at once. */
  markStamped(stopId: string, alsoIds?: readonly string[]): void;
  /** Head for this stop instead of the nearest one; null goes back to the nearest. */
  setTarget(stopId: string | null): void;
  /** A stop was walked past: leave it behind, or go back to it. */
  skipPassed(): void;
  returnToPassed(): void;
  /** Walking the other way on purpose: follow the course in that direction. */
  walkThisWay(): void;
  /** Voice guidance starts on for this visitor unless they have chosen (see speaksByDefault). */
  voiceByDefault: boolean;
  /** Far from the course, the visitor chose a walking route after all (anyone; a guest is offered signing up first). */
  chooseWalk(): void;
  signedIn: boolean;
  /** Keep the screen on while navigating (the visitor's choice on this device, on until they turn it off). */
  awake: boolean;
  setAwake(on: boolean): void;
  /** How tall the navigation toast is (0 when hidden), so a page can keep that room free at the bottom. */
  toastPx: number;
  setToastPx(px: number): void;
  /** How far down from the top of the screen the instruction banner reaches on the map (0 when none), so the sheet stops below it. */
  bannerPx: number;
  setBannerPx(px: number): void;
  /**
   * On the map, during a navigation, the bottom of the screen belongs to one thing at a time: the navigation controls, or the
   * sheet (a course's or a place's details). True while the sheet has it; the controls then slide away (NavigationHud).
   */
  sheetUp: boolean;
  setSheetUp(up: boolean): void;
}

const NavigationContext = createContext<NavigationApi>({ session: null, start: () => {}, stop: () => {}, markStamped: () => {}, setTarget: () => {}, skipPassed: () => {}, returnToPassed: () => {}, walkThisWay: () => {}, voiceByDefault: false, chooseWalk: () => {}, signedIn: false, awake: true, setAwake: () => {}, toastPx: 0, setToastPx: () => {}, bannerPx: 0, setBannerPx: () => {}, sheetUp: false, setSheetUp: () => {} });

/**
 * A GPS that walks the course by itself (N3-1): `?navsim=1` (with `speed`, `noise`, `from`, `accuracy`) on the first page
 * opened. Read once when this module loads in the browser, before any page changes the address; local development and
 * Vercel Preview only, never production.
 */
const SIM =
  typeof window !== "undefined" && (process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_VERCEL_ENV === "preview") ? simOptions(window.location.search) : null;

const AWAKE_KEY = "ktrg-nav-awake";
/** The screen stays on unless this visitor turned it off on this device (localStorage: a per-viewer convenience). */
const awakeSaved = () => {
  try {
    return window.localStorage.getItem(AWAKE_KEY) !== "0";
  } catch {
    return true;
  }
};

export function NavigationProvider({ children, signedIn, voiceByDefault = false }: { children: ReactNode; signedIn: boolean; voiceByDefault?: boolean }) {
  const controller = useRef<NavigationController | null>(null);
  const [session, setSession] = useState<NavSession | null>(null);
  const [toastPx, setToastPx] = useState(0);
  const [bannerPx, setBannerPx] = useState(0);
  const [sheetUp, setSheetUp] = useState(false);
  const [awake, setAwakeState] = useState(() => (typeof window === "undefined" ? true : awakeSaved()));
  const setAwake = useCallback((on: boolean) => {
    setAwakeState(on);
    try {
      window.localStorage.setItem(AWAKE_KEY, on ? "1" : "0");
    } catch {
      // private window: the choice lasts for this visit only
    }
  }, []);
  // Read when a path is wanted, so signing in or out during a session takes effect without restarting it.
  const signedInRef = useRef(signedIn);
  // For the status poll: which spot each stop's status is read from (itself, or the waypoint its stamp follows).
  const statusFrom = useRef<Record<string, string>>({});
  useEffect(() => {
    signedInRef.current = signedIn;
  }, [signedIn]);

  const stop = useCallback(() => {
    controller.current?.stop();
    controller.current = null;
    setSession(null);
    clearResume(typeof window === "undefined" ? undefined : window.localStorage); // ended by hand: do not pick it up again after a reload
  }, []);

  const start = useCallback<NavigationApi["start"]>(({ routeId, routeName, access, stops, model }) => {
    controller.current?.stop();
    statusFrom.current = Object.fromEntries(Object.entries(stops).map(([id, info]) => [id, info.statusSpotId ?? id]));
    const c = createNavigationController({
      model,
      geo: SIM && model.line.length >= 2 ? simulatedGeo(model.line, SIM) : typeof navigator !== "undefined" ? navigator.geolocation : undefined,
      doc: document,
      now: () => Date.now(),
      loadStamps: fetchMyStamps,
      loadWaiting: () => getOutbox().waitingSpots(),
      // Signed out: the guest route (the far card offers signing up first, but never requires it).
      fetchPath: (spotId, from): Promise<PathAnswer> => requestPath(spotId, from, !signedInRef.current),
      onChange: (snapshot) => setSession((s) => (s && controller.current === c ? { ...s, snapshot } : s)),
    });
    controller.current = c;
    saveResume(typeof window === "undefined" ? undefined : window.localStorage, { routeId, at: Date.now() });
    setSession({ routeId, routeName, access, stops, model, snapshot: c.snapshot });
    void c.start();
  }, []);

  const markStamped = useCallback((stopId: string, alsoIds?: readonly string[]) => controller.current?.markStamped(stopId, alsoIds), []);
  const chooseWalk = useCallback(() => controller.current?.chooseWalk(), []);
  const setTarget = useCallback((stopId: string | null) => controller.current?.setTarget(stopId), []);
  const skipPassed = useCallback(() => controller.current?.skipPassed(), []);
  const returnToPassed = useCallback(() => controller.current?.returnToPassed(), []);

  const walkThisWay = useCallback(() => controller.current?.walkThisWay(), []);

  const running = session !== null;

  // The screen stays on while a navigation runs (2026-11-16, user: wake lock on by default, with an on/off switch: it uses
  // more battery on a long course), because the screen is the guidance. The browser lets the lock go whenever the page is hidden, so it is taken again on coming back; released at the
  // end. Where the browser has no wake lock nothing happens.
  useEffect(() => {
    if (!running || !awake || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const take = () => {
      if (document.hidden || gone) return;
      navigator.wakeLock
        .request("screen")
        .then((l) => {
          if (gone) void l.release();
          else lock = l;
        })
        .catch(() => {}); // refused (battery saver, no permission): the walk goes on without it
    };
    take();
    document.addEventListener("visibilitychange", take);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", take);
      void lock?.release().catch(() => {});
    };
  }, [running, awake]);

  // A place can close during the walk: asked once a minute and on coming back, only while the page is in view.
  useEffect(() => {
    if (!running) return;
    const poll = async () => {
      if (document.hidden) return;
      const polled = await fetchStatuses();
      if (!polled) return;
      // Each stop reads the status of the spot its stamp follows (a 遥拝 / closure waypoint), as on the stop's page.
      const statuses = new Map(Object.entries(statusFrom.current).flatMap(([id, from]) => (polled.has(from) ? [[id, polled.get(from)!] as const] : [])));
      controller.current?.setStatuses(statuses);
      setSession((s) => s && { ...s, stops: Object.fromEntries(Object.entries(s.stops).map(([id, info]) => [id, { ...info, status: statuses.get(id) ?? info.status }])) });
    };
    const timer = setInterval(() => void poll(), 60_000);
    const onVisible = () => void poll();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [running]);

  // Leaving the site (or a full reload) ends the session; nothing is kept.
  useEffect(() => () => controller.current?.stop(), []);

  const api = useMemo(() => ({ session, start, stop, markStamped, setTarget, skipPassed, returnToPassed, walkThisWay, voiceByDefault, chooseWalk, signedIn, awake, setAwake, toastPx, setToastPx, bannerPx, setBannerPx, sheetUp, setSheetUp }), [session, start, stop, markStamped, setTarget, skipPassed, returnToPassed, walkThisWay, voiceByDefault, chooseWalk, signedIn, awake, setAwake, toastPx, bannerPx, sheetUp]);
  return <NavigationContext.Provider value={api}>{children}</NavigationContext.Provider>;
}

export const useNavigation = () => useContext(NavigationContext);
