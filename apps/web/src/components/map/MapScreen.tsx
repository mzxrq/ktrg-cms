"use client";

import { StatusBanner } from "@/components/StatusBanner";
import { DraftPositionNote, NoStampChip, StampCard } from "@/components/StopParts";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, } from "react";
import { useLingui } from "@lingui/react/macro";
import { ChevronUpIcon, CloseIcon, ExternalIcon, ListIcon, StampIcon } from "@/components/icons";
import { BookmarkButton } from "@/components/BookmarkButton";
import { ElevationProfile } from "@/components/ElevationProfile";
import { PlaceLine } from "@/components/PlaceLine";
import { RichText } from "@/components/RichText";
import { RouteStats } from "@/components/RouteStats";
import { StampHere } from "@/components/StampHere";
import { useRouteLine } from "./useRouteLine";
import { useCategoryNames } from "./PlacesPanel";
import { NAV_HANDOFF_MS, NAV_RESUME_EVENT, NavigationResume, NavigationStart } from "@/components/navigation/NavigationHud";
import { useNavigation } from "@/components/navigation/NavigationProvider";
import { StatusWord } from "@/components/StatusWord";
import { LOW_QUERY, WIDE_QUERY, watchQuery } from "@/lib/screen";
import { mapMemory, resumeFrom } from "@/lib/map-memory";
import { previewRoutes } from "@/lib/landing-story";
import { fenceOf, sheetHeightPx, type MapScreenPoint, type MapScreenRoute, type MapScreenStop, type SheetSnap } from "@/lib/map-screen";
import type { MapSettings } from "@/lib/map-settings";
import type { StampMock } from "@/lib/stamp-flow";
import { MapScreenCanvasLoader } from "./MapScreenCanvasLoader";
import { MapSheet } from "./MapSheet";
import { SheetHero } from "./SheetHero";
import { RoutePhoto } from "@/components/RoutePhoto";
import { RoutePill } from "@/components/RoutePill";
import { buttonStyle } from "@/components/button";
import { Hours } from "@/components/places/Hours";
import type { PlaceGroup } from "@/lib/places";
import { NameRuby } from "@/components/Ruby";

// The map tab (WBS 3.2.10): a map of the whole trail with a bottom sheet that never hides it. Nothing is
// chosen at first: the sheet offers the 19 courses. Choose a course (on the map or in the
// sheet) and the other areas fold away while its path and stops appear; choose a stop and the sheet shows it, with
// the stamp button for someone who is signed in. Anyone may look around; navigation and stamps are for accounts.

const linkButton = buttonStyle("secondary", "md", "flex w-full");
// Room kept under the sheet for the floating tab bar (a rail on wide screens).
const TAB_ROOM_REM = 5.5;
// From this width (a desktop) the map fills the whole area beside the sidebar, and what a phone shows in a bottom sheet
// (the courses, the chosen course or stop) is a panel floating at the left of the map.
const PANEL_REM = 26; // the panel's width
const LOW_PANEL_REM = 20; // on a phone on its side, so the map keeps most of the screen
const RAIL_REM = 4.5; // its width when folded
const SOON_CIRCLE = "border-transparent bg-line/25 text-muted"; // a course not ready yet: a plain grey disc
const PANEL_MARGIN_REM = 0.75; // its gap to the map's edges

const subscribeWide = (onChange: () => void) => watchQuery(WIDE_QUERY, onChange);

export function MapScreen({
  routes,
  settings,
  locale,
  loginHref,
  stampMock,
  initialRouteId = null,
  initialStopId = null,
  initialPlace = null,
  loosePoints = [],
  asked = null,
}: {
  /** Places of the directory on no course: on the map while no course is open. */
  loosePoints?: MapScreenPoint[];
  /** The kind of place the list of places (/places) opened the map for. */
  asked?: PlaceGroup | "all" | null;
  /** Open with this course (and stop) chosen, as when a place page links here with "show in the map". */
  initialRouteId?: string | null;
  initialStopId?: string | null;
  /** A place to bring into view and open: one of that course's (a route page's "nearby places"), or with no course, any
   *  place (the place's own page), whose sheet then opens over the whole map. */
  initialPlace?: MapScreenPoint | null;
  routes: MapScreenRoute[];
  settings: MapSettings;
  locale: string;
  loginHref: string;
  /** Development only: pretend answers for the stamp button. */
  stampMock?: StampMock;
}) {
  const { t } = useLingui();
  const wrap = useRef<HTMLDivElement>(null);
  const nav = useNavigation();
  const { toastPx: navToastPx, bannerPx: navBannerPx, setSheetUp } = nav;
  // Coming back from a course's page: the same course, stop, sheet and view as when the visitor left.
  const [returning] = useState(() =>
    asked ? null : resumeFrom(mapMemory, { routeIds: routes.map((r) => r.id), wantedRouteId: initialRouteId, wantedStopId: initialStopId, wantedPlaceId: initialPlace?.id ?? null, navigating: nav.session !== null }),
  );
  // Coming back to the map during a navigation opens its course again.
  const [routeId, setRouteId] = useState<string | null>(returning ? returning.routeId : (initialRouteId ?? nav.session?.routeId ?? null));
  const [stopId, setStopId] = useState<string | null>(returning ? returning.stopId : initialRouteId ? initialStopId : null);
  // The stop was opened from the sutra mound pins, not from its course: it is then shown without the course's numbering.
  const [viaMounds, setViaMounds] = useState(returning?.viaMounds ?? false);
  // A nearby place (a shop, a toilet ...) tapped on the map: shown in the sheet over the course or stop, which 戻る brings back.
  const [place, setPlace] = useState<MapScreenPoint | null>(null);
  // Coming to the map during a navigation, also from ナビ開始 on the course's page: the navigation has the bottom of the screen; the sheet waits below.
  const [snap, setSnap] = useState<SheetSnap>(returning?.snap ?? (nav.session && (!initialRouteId || initialRouteId === nav.session.routeId) ? "hidden" : initialRouteId ? "half" : "peek"));
  useEffect(() => {
    mapMemory.place = { routeId, stopId, viaMounds, snap };
  }, [routeId, stopId, viaMounds, snap]);
  const [available, setAvailable] = useState(520);
  // The room under the sheet taken by the tab bar (none on a wide screen, where it is a rail).
  const [tabPx, setTabPx] = useState(88);
  // On a desktop: how much of the map's left side the panel covers.
  const [panelPx, setPanelPx] = useState(0);
  // On a desktop: the panel folded to a narrow rail, for more map. Choosing something opens it again.
  const [folded, setFolded] = useState(false);
  const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE_QUERY).matches, () => false);
  // When a navigation starts, the sheet steps down on a phone so the map and the navigation toast are in view.
  // Adjusted while rendering (the pattern React recommends for state that follows another value).
  const navRouteId = nav.session?.routeId ?? null;
  const [seenNavRouteId, setSeenNavRouteId] = useState(navRouteId);
  // Where the sheet was when the navigation began, so ending it puts the screen back as it was.
  const [snapBeforeNav, setSnapBeforeNav] = useState<SheetSnap | null>(null);
  if (seenNavRouteId !== navRouteId) {
    setSeenNavRouteId(navRouteId);
    if (navRouteId && !seenNavRouteId && !wide) {
      setSnapBeforeNav(snap);
      setSnap("hidden");
    } else if (navRouteId && !wide) setSnap("hidden");
    else if (!navRouteId && snapBeforeNav !== null) {
      // Only if the visitor has not moved the sheet since: the start put it away.
      if (snap === "hidden") setSnap(snapBeforeNav);
      setSnapBeforeNav(null);
    }
  }

  // Below the sheet: the tab bar, and the navigation toast while one runs (on a desktop the toast is beside the panel).
  const bottomPx = tabPx + (wide ? 0 : nav.toastPx);

  // During a navigation on a phone the bottom of the screen holds one thing at a time: the navigation controls or the sheet.
  // Opening the sheet first sends the controls away, then raises the sheet; putting the sheet away brings them back.
  const navigating = nav.session !== null && !wide;
  useEffect(() => {
    setSheetUp(navigating && snap !== "hidden");
  }, [navigating, snap, setSheetUp]);
  useEffect(() => () => setSheetUp(false), [setSheetUp]);
  const handoff = useRef({ navigating, snap });
  useEffect(() => {
    handoff.current = { navigating, snap };
  }, [navigating, snap]);
  const openSheet = useCallback(
    (next: SheetSnap | ((s: SheetSnap) => SheetSnap)) => {
      const { navigating: on, snap: now } = handoff.current;
      if (!on || now !== "hidden") return setSnap(next);
      setSheetUp(true);
      window.setTimeout(() => setSnap(next), NAV_HANDOFF_MS);
    },
    [setSheetUp],
  );
  // 「ナビにもどる」 on the navigation banner.
  const [resumeTick, setResumeTick] = useState(0);
  useEffect(() => {
    const resume = () => {
      setSnap("hidden");
      setStopId(null);
      if (navRouteId) setRouteId(navRouteId); // the visitor may have been looking at another course
      setResumeTick((n) => n + 1);
    };
    window.addEventListener(NAV_RESUME_EVENT, resume);
    return () => window.removeEventListener(NAV_RESUME_EVENT, resume);
  }, [navRouteId]);

  const route = routes.find((r) => r.id === routeId) ?? null;
  const chosen = route !== null || place !== null;
  const stop = route?.stops?.find((s) => s.id === stopId) ?? null;

  // At its top resting place the sheet covers the whole page, so the site's own top bar steps aside.
  useEffect(() => {
    const covered = snap === "full" && !wide;
    document.body.classList.toggle("map-sheet-full", covered);
    return () => document.body.classList.remove("map-sheet-full");
  }, [snap, wide]);

  // With a course or stop chosen, a phone's tab bar steps aside (see globals.css).
  useEffect(() => {
    document.body.classList.toggle("map-tabs-hidden", chosen);
    return () => document.body.classList.remove("map-tabs-hidden");
  }, [chosen]);

  // The page behind does not scroll: the map and the sheet are the screen.
  useEffect(() => {
    document.body.classList.add("map-screen-active");
    window.scrollTo(0, 0); // a swipe while it was loading may have scrolled the page; the lock above keeps it from being scrolled back
    return () => document.body.classList.remove("map-screen-active");
  }, []);

  // The room the sheet may use: the screen's height minus the tab bar.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const wide = window.matchMedia("(min-width: 768px)").matches;
      const tab = wide || chosen ? 0 : TAB_ROOM_REM * rem;
      setTabPx(tab);
      // A navigation on a phone: the bottom strip and the top banner are drawn over the map, and the sheet fits between them
      // (its handle must stay in view, or it cannot be pulled back down).
      const navRoom = !window.matchMedia(WIDE_QUERY).matches ? navToastPx + navBannerPx : 0;
      setPanelPx(window.matchMedia(WIDE_QUERY).matches ? ((folded ? RAIL_REM : window.matchMedia(LOW_QUERY).matches ? LOW_PANEL_REM : PANEL_REM) + 2 * PANEL_MARGIN_REM) * rem : 0);
      setAvailable(Math.max(240, el.clientHeight - tab - navRoom));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [chosen, folded, navToastPx, navBannerPx]);

  // On a narrow screen the sheet rises to show what was chosen; on a desktop the panel just shows it.
  const chooseRoute = useCallback(
    (id: string) => {
      setPlace(null);
      setRouteId(id);
      setStopId(null);
      setViaMounds(false);
      setFolded(false);
      if (!wide) openSheet("half");
    },
    [wide, openSheet],
  );
  const chooseStop = useCallback(
    (routeId: string, id: string, fromMounds = false) => {
      setPlace(null);
      setRouteId(routeId);
      setStopId(id);
      setViaMounds(fromMounds);
      setFolded(false);
      if (!wide) openSheet((s) => (s === "peek" || s === "hidden" ? "half" : s));
    },
    [wide, openSheet],
  );
  const choosePlace = useCallback(
    (p: MapScreenPoint) => {
      setPlace(p);
      setFolded(false);
      if (!wide) openSheet((s) => (s === "peek" || s === "hidden" ? "half" : s));
    },
    [wide, openSheet],
  );
  const back = useCallback(() => {
    if (place) {
      setPlace(null);
      if (!routeId && !wide) setSnap("peek");
    } else if (stopId) setStopId(null);
    else {
      setRouteId(null);
      if (!wide) setSnap("peek");
    }
  }, [place, routeId, stopId, wide]);

  useEffect(() => {
    if (!routeId && !place) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("dialog[open]") && back(); // Esc in a dialog closes only the dialog
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [routeId, place, back]);

  const routeName = route?.name ?? "";

  // スタンプ in a course's action row: the sheet rises (if it was down) and its list of stamp places comes into view.
  const toStamps = () => {
    if (snap !== "half" && snap !== "full") setSnap("half");
    // After MapSheet's slide (240 ms), so the list is laid out where it will stay. Only the sheet's own list scrolls:
    // scrollIntoView also scrolled the page under the map, which pushed the whole screen up.
    window.setTimeout(() => {
      const heading = document.getElementById("sheet-stamps");
      const list = heading?.closest<HTMLElement>(".overflow-y-auto");
      if (!heading || !list) return;
      list.scrollTo({ top: list.scrollTop + heading.getBoundingClientRect().top - list.getBoundingClientRect().top, behavior: "smooth" });
    }, 300);
  };

  const homeHeader = (
    <div>
      <h1 className="sr-only font-serif text-2xl font-bold leading-snug text-accent wide:not-sr-only">{t`コースの一覧`}</h1>
      <div className="wide:hidden">
        <RouteChips routes={routes} onChoose={chooseRoute} selectedId={routeId} />
      </div>
    </div>
  );

  // The banner at the top of the chosen course or stop: its photo (a stop without one shows its course's) with the
  // name written over it. A course's is lower, so its buttons are in view with the sheet at half height.
  const photo = stop?.photo ?? route?.photo ?? null;
  const heroNumber = place ? null : stop ? (stop.order === null || viaMounds ? null : stop.order) : (route?.order ?? null);
  const backLabel = place || stop ? t`戻る` : navigating ? t`ナビに戻る` : t`全体マップ`;
  const onBack = !place && !stop && navigating ? () => window.dispatchEvent(new Event(NAV_RESUME_EVENT)) : back;
  // A phone (2026-12-04, user): the number, the bookmark and the ✕ beside the sheet's drag row, so the name has the whole width.
  const topStart =
    !wide && !place && heroNumber !== null ? (
      <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-full bg-brand-strong text-lg font-bold text-on-brand-strong">
        {heroNumber}
      </span>
    ) : null;
  const topEnd =
    !wide && (place || route) ? (
      // As big as the number badge (2026-12-04, user: the 48 px buttons sat too close to the edge): 36 px, an agreed
      // exception to the 48 px tap target.
      <span className="flex items-center gap-1.5 [&_.tap-target]:size-9 [&_.tap-target]:min-h-9 [&_.tap-target]:min-w-9 [&_svg]:size-5">
        {route && !stop && !place ? <BookmarkButton id={route.id} compact noteAtEnd /> : null}
        <button type="button" onClick={onBack} aria-label={backLabel} title={backLabel} className="inline-flex size-9 min-h-9 items-center justify-center rounded-full bg-surface text-ink hover:bg-line/40">
          <CloseIcon />
        </button>
      </span>
    ) : null;
  const hero = place ? (
    <SheetHero short photo={place.photo ?? null} title={place.name} lang={place.nameLang} eyebrow={route ? <span lang={route.nameLang}>{routeName}</span> : null} backLabel={backLabel} onBack={onBack} />
  ) : route ? (
    <SheetHero
      short={!stop}
      photo={photo}
      number={heroNumber}
      title={stop ? stop.name : route.name}
      lang={stop ? stop.nameLang : route.nameLang}
      eyebrow={
        stop ? (
          <span lang={route.nameLang}>{routeName}</span>
        ) : route.prefecture || route.municipality ? (
          <>
            <PlaceLine prefecture={route.prefecture} place={route.municipality} locale={locale} />
          </>
        ) : null
      }
      backLabel={backLabel}
      onBack={onBack}
      actions={stop ? undefined : <CourseActions route={route} onStamps={toStamps} />}
    />
  ) : null;

  const detailBody = place ? (
    <PointPanel point={place} />
  ) : stop && route ? (
      <StopPanel route={route} stop={stop} showNumber={!viaMounds} locale={locale} loginHref={loginHref} stampMock={stampMock} />
    ) : route ? (
      <RoutePanel route={route} onChooseStop={(id) => chooseStop(route.id, id)} />
    ) : null;
  const hasDetail = route !== null || place !== null;

  const homeBody = (
    <div className="flex flex-col gap-5 px-4 pb-4">
      <Link href={asked && asked !== "all" ? `/places?group=${asked}` : "/places"} className={buttonStyle("secondary", "md", "flex wide:mt-2")}>
        <ListIcon />
        {t`店舗・施設を一覧で見る`}
      </Link>
      <CourseList routes={routes} onChoose={chooseRoute} locale={locale} />
    </div>
  );

  // The sheet (a bottom sheet on a phone, a panel at the left on a desktop) shows the home content, or the chosen course
  // or stop.
  const showDetailInSheet = hasDetail;

  // The course list is never put away completely (2026-12-04, user): pulled down, it stays at its lowest height. A chosen course
  // or place goes down to its minimized bar; a navigation still sends the sheet away for its own strip.
  const settle = (next: SheetSnap) => setSnap(next === "hidden" && !navigating && !route && !place ? "peek" : next);

  return (
    <div className="relative">
    <div
      ref={wrap}
      className={`trail-map map-screen relative h-dvh w-full overflow-hidden md:[--tab-room:0rem] ${chosen ? "[--tab-room:0rem]" : "[--tab-room:calc(5.5rem+env(safe-area-inset-bottom))]"}`}
    >
      <NavigationResume routes={routes} onResume={setRouteId} />
      <MapScreenCanvasLoader
        routes={routes}
        routeId={routeId}
        stopId={stopId}
        onSelectRoute={chooseRoute}
        onSelectStop={chooseStop}
        onSelectMound={(routeId, id) => chooseStop(routeId, id, true)}
        onSelectPlace={choosePlace}
        focusPlace={initialPlace}
        loosePoints={loosePoints}
        asked={asked}
        startCamera={returning?.camera ?? null}
        coveredPx={wide ? 0 : snap === "hidden" && !navigating && (route || place) ? MINI_BAR_PX : sheetHeightPx(snap, available) + bottomPx}
        coveredLeftPx={panelPx}
        controlsTopPx={wide ? 0 : navBannerPx}
        settings={settings}
        user={nav.session?.snapshot.position ?? null}
        towardsDeg={nav.session?.snapshot.state.bearingDeg ?? null}
        far={nav.session?.snapshot.state.far ?? false}
        resumeTick={resumeTick}
        guide={nav.session?.snapshot.pathLine ?? null}
        fence={fenceOf(nav.session?.model.stops ?? [], nav.session?.snapshot.state ?? null)}
      />
      {/* A phone, a course (or place) chosen, put away: not gone, but a small bar with its name and what to do next (2026-12-04,
          user). During a navigation the sheet still steps fully aside for the navigation's own strip. */}
      {!wide && snap === "hidden" && !navigating && (route || place) ? (
        <MiniBar
          title={place ? place.name : stop ? stop.name : `${route!.order}. ${route!.name}`}
          lang={place ? place.nameLang : stop ? stop.nameLang : route!.nameLang}
          route={place ? null : route}
          onOpen={() => setSnap("half")}
          onClose={back}
          onStamps={toStamps}
        />
      ) : null}
      {!wide && snap === "hidden" && (navigating || (!route && !place)) ? (
        <button
          type="button"
          onClick={() => openSheet(route ? "half" : "peek")}
          // Measured from the screen, as the tab bar is, so it stays put when the tab bar steps aside for a chosen course.
          className={`tap-target fixed ${navToastPx > 0 ? "bottom-[calc(var(--tabbar-room)+var(--bar-inset)+var(--nav-toast)+0.25rem)]" : "bottom-[calc(5rem+env(safe-area-inset-bottom))]"} left-3 z-[6] md:absolute md:bottom-[calc(1rem+var(--nav-toast,0px))] flex items-center gap-2 rounded-full bg-paper px-4 text-lg font-bold text-ink shadow-[0_4px_16px_rgb(0_0_0/0.28)]`}
        >
          <ChevronUpIcon size={22} />
          {route ? t`コース情報を見る` : t`コース一覧を見る`}
        </button>
      ) : null}
      <MapSheet panel={wide} folded={wide && folded} onFold={() => setFolded(!folded)} rail={<RouteChips column routes={routes} onChoose={chooseRoute} selectedId={routeId} />} snap={snap} onSnap={settle} available={available} topStart={showDetailInSheet ? topStart : null} topEnd={showDetailInSheet ? topEnd : null} belowBanner={!wide && navBannerPx > 0} tabPx={bottomPx} header={showDetailInSheet ? null : homeHeader} contentKey={`${routeId ?? ""}/${stopId ?? ""}/${place?.id ?? ""}`}>
        {showDetailInSheet ? (
          <div className="flex flex-col gap-4">
            {hero}
            {detailBody}
          </div>
        ) : (
          homeBody
        )}
      </MapSheet>
    </div>

    </div>
  );
}

/** How much of the map the minimized bar covers, for framing what is in view above it. */
const MINI_BAR_PX = 140;

/**
 * A chosen course put away on a phone (2026-12-04, user, in place of hiding the sheet and a 「コース情報を見る」 button): its name
 * (cut short when long; a tap raises the sheet), a bookmark and a ✕ back to the overview, and under them the course page, the
 * navigation and its stamp places. A nearby place shows only its name and the ✕.
 */
function MiniBar({ title, lang, route, onOpen, onClose, onStamps }: { title: string; lang: "ja" | "en"; route: MapScreenRoute | null; onOpen: () => void; onClose: () => void; onStamps: () => void }) {
  const { t } = useLingui();
  return (
    <section aria-label={t`詳細情報`} className="fixed inset-x-0 bottom-0 z-[6] flex flex-col gap-2 rounded-t-2xl bg-paper px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 shadow-[0_-4px_24px_rgb(0_0_0/0.28)]">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onOpen} aria-expanded={false} className="tap-target flex min-w-0 flex-1 items-center gap-2 text-left">
          <ChevronUpIcon size={20} />
          <span lang={lang} className="min-w-0 truncate text-xl font-bold">
            {title}
          </span>
        </button>
        {route ? <BookmarkButton id={route.id} compact noteAtEnd /> : null}
        <button type="button" onClick={onClose} aria-label={t`閉じる`} title={t`閉じる`} className="tap-target inline-flex shrink-0 items-center justify-center rounded-full bg-surface text-ink hover:bg-line/40">
          <CloseIcon />
        </button>
      </div>
      {route ? <CourseActions route={route} onStamps={onStamps} /> : null}
    </section>
  );
}

/**
 * A course's three next steps on a phone, one row: its page, the navigation, and its stamp places. The same row under the name
 * in the half-height sheet and in the minimized bar (one copy, CLAUDE.md working default 9).
 */
function CourseActions({ route, onStamps, className = "" }: { route: MapScreenRoute; onStamps: () => void; className?: string }) {
  const { t } = useLingui();
  // One line each, small text (2026-12-04, user: never two lines). ナビ開始 is ink, not brand red: white on the red is only
  // allowed as large bold text (contrast.test.ts), which does not fit a third of a phone's width.
  // shrink-0: an English label is long enough that flex squeezed the icon to a dot.
  const small = "inline-flex min-w-0 gap-1.5 whitespace-nowrap px-2 [&_svg]:shrink-0";
  const chip = buttonStyle("secondary", "sm", small);
  return (
    // Each as wide as its words, the rest of the row shared; with no navigation to start the other two share it.
    <div className={`flex gap-2 [&>*]:flex-auto ${className}`}>
      <button type="button" onClick={onStamps} className={chip}>
        <StampIcon size={24} />
        {t`スタンプ`}
      </button>
      {route.status === "ready" ? <NavigationStart route={route} more={null} compact={buttonStyle("primary", "sm", small)} /> : null}
      <Link href={route.href} className={chip}>
        <ExternalIcon size={22} />
        {t`詳細`}
      </Link>
    </div>
  );
}

/** The 19 courses as numbered buttons, the open ones first, so a course can be chosen without finding its area on the map. */
function RouteChips({ routes, onChoose, selectedId, column = false }: { routes: MapScreenRoute[]; onChoose: (id: string) => void; selectedId: string | null; column?: boolean }) {
  const { t } = useLingui();
  const ordered = previewRoutes(routes, routes.length);
  return (
    <div role="group" aria-label={t`コースを選択`} className={column ? "mt-2 flex min-h-0 flex-1 flex-col items-center gap-2 overflow-y-auto pb-3 [scrollbar-width:thin]" : "-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-2"}>
      {ordered.map((r) => {
        const order = r.order;
        const name = r.name;
        const label = t`${order}. ${name}`;
        return (
          <button
            key={r.id}
            type="button"
            onClick={() => onChoose(r.id)}
            aria-label={label}
            aria-pressed={r.id === selectedId}
            className={`tap-target grid size-12 shrink-0 place-items-center rounded-full border-[3px] text-lg font-bold tracking-[-0.05em] ${
              r.id === selectedId ? "bg-selected text-on-selected" : r.status === "soon" ? "hover:bg-line/40" : "bg-paper text-ink hover:bg-surface"
            } ${r.status === "soon" ? SOON_CIRCLE : "border-brand"}`}
          >
            {r.order}
          </button>
        );
      })}
    </div>
  );
}

/** Every course as a row, the open ones first, so a course can be chosen by its name without finding it on the map. */
function CourseList({ routes, onChoose, locale }: { routes: MapScreenRoute[]; onChoose: (id: string) => void; locale: string }) {
  const ordered = previewRoutes(routes, routes.length);
  return (
    <ol className="flex flex-col gap-2">
      {ordered.map((r) => (
        <li key={r.id}>
          <button type="button" onClick={() => onChoose(r.id)} className="tap-target block w-full rounded-lg text-left hover:opacity-95">
            <RoutePill
              route={r}
              brief
              name={r.nameKana ? <NameRuby title={{ text: r.name, lang: r.nameLang, fallback: false }} reading={r.nameKana} /> : <span lang={r.nameLang}>{r.name}</span>}
              place={r.prefecture || r.municipality ? <PlaceLine prefecture={r.prefecture} place={r.municipality} locale={locale} /> : null}
              photo={r.photo?.src ?? null}
              focus={r.photo?.focus}
            />
          </button>
        </li>
      ))}
    </ol>
  );
}

/** How many stops show before 「すべて見る」: the sheet stays short. */
const STOPS_SHOWN = 4;

/** The stamp places of a course: a photo, the name, and how long the walk from the place before takes. */
function StopRows({ route, onChooseStop }: { route: MapScreenRoute; onChooseStop: (id: string) => void }) {
  const { t } = useLingui();
  const [all, setAll] = useState(false);
  const shown = all ? route.spots : route.spots.slice(0, STOPS_SHOWN);
  const rides = { ferry: (n: number) => t`船で約${n}分`, bus: (n: number) => t`バスで約${n}分`, train: (n: number) => t`電車で約${n}分`, other: (n: number) => t`交通機関で約${n}分` };
  return (
    <section>
      <h2 id="sheet-stamps" className="scroll-mt-2 pb-2 text-lg font-bold">{t`スタンプスポット`}</h2>
      <ol className="flex flex-col gap-2">
        {shown.map((spot) => {
          const onMap = route.stops?.some((x) => x.id === spot.id) ?? false;
          const leg = spot.fromPrev;
          // The look of a course in the list: the photo at the right, fading into the card.
          const row = (
            <>
              <span className="absolute inset-y-0 right-0 block w-2/5 overflow-hidden">
                <RoutePhoto src={spot.photo?.src ?? null} alt="" />
                <span aria-hidden="true" className="absolute inset-0 bg-linear-to-r from-surface from-20% to-transparent to-85%" />
              </span>
              <span className="relative flex min-h-20 flex-col justify-center py-2.5 pl-4 pr-[34%]">
                <span lang={spot.nameLang} className="block text-lg font-bold leading-snug">
                  {spot.name}
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-base leading-snug">
                  <StatusWord status={spot.status} />
                  {spot.stamped === true ? <span className="font-bold">{t`スタンプ済み`}</span> : null}
                  {leg ? <span className="tabular-nums">{leg.mode ? rides[leg.mode](leg.minutes) : t`徒歩約${leg.minutes}分`}</span> : null}
                </span>
              </span>
              <span className={`absolute right-3 top-3 grid size-8 place-items-center rounded-full text-lg font-bold tabular-nums ${spot.stamped ? "bg-shu text-on-shu" : "badge-pattern bg-brand-strong text-on-brand-strong"}`}>{spot.order}</span>
            </>
          );
          const rowClass = "tap-target relative block w-full overflow-hidden rounded-lg bg-surface text-left";
          return (
            <li key={spot.id}>
              {onMap ? (
                <button type="button" onClick={() => onChooseStop(spot.id)} className={rowClass}>
                  {row}
                </button>
              ) : (
                <Link href={spot.href} className={rowClass}>
                  {row}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
      {route.spots.length > STOPS_SHOWN ? (
        <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className={buttonStyle("secondary", "md", "mt-2 flex w-full")}>
          {all ? t`折りたたむ` : t`すべて見る（${route.spots.length}か所）`}
        </button>
      ) : null}
      {route.spots.some((s) => s.fromPrev) ? <p className="pt-2 text-base leading-snug text-muted">{t`所要時間は前のスポットからの目安です（休憩を含みません）。実際と異なる場合があります。`}</p> : null}
      {route.stops ? null : <p className="pt-2 text-base text-muted">{t`地図上のスポット表示は準備中です。`}</p>}
    </section>
  );
}

function RoutePanel({
  route,
  onChooseStop,
}: {
  route: MapScreenRoute;
  onChooseStop: (id: string) => void;
}) {
  const { t } = useLingui();
  const { stampedCount, spotCount } = route;
  // With a graph on show, the course's own line is loaded now (not left for later), so the graph is the interactive one.
  const fetched = useRouteLine(route.elevations && route.hasLine && !route.line ? route.id : null);
  const more = (
    <Link href={route.href} className={linkButton}>
      {t`詳しく見る`}
    </Link>
  );
  return (
    <div className="flex flex-col gap-4 px-4">
      {route.status === "soon" ? <p className="rounded-lg bg-surface p-4 text-lg font-bold">{t`このコースは準備中です。`}</p> : null}

      {/* The stamp count is one of the figures, after the time (2026-12-04, user): signed out how many there are, signed in got / all. */}
      <RouteStats route={route} icons extra={spotCount > 0 ? { label: t`スタンプ`, value: stampedCount === null ? t`${spotCount}個` : `${stampedCount} / ${spotCount}`, icon: <StampIcon /> } : null} />

      {/* What can be done from the map comes first, so it is seen at half height. The reading is on the course's own page. */}
      {/* A phone has these in the row under the name (CourseActions); a desktop panel keeps the big buttons. */}
      {route.status === "ready" ? (
        <div className="hidden wide:block">
          <NavigationStart route={route} more={more} />
        </div>
      ) : null}

      {route.spots.length > 0 ? (
        <StopRows key={route.id} route={route} onChooseStop={onChooseStop} />
      ) : route.status === "ready" ? (
        <p className="rounded-lg bg-surface p-4 text-lg">{t`スタンプスポットは準備中です。`}</p>
      ) : null}

      {route.elevations ? <ElevationProfile elevations={route.elevations} distanceKm={route.distanceKm} routeLine={fetched?.line} lineElevations={fetched?.elevations} rides={route.rides} climbSaid={route.elevationGainM !== null} /> : null}
    </div>
  );
}

/** A nearby place in the sheet: what kind it is, when it is open, and its few words. */
function PointPanel({ point }: { point: MapScreenPoint }) {
  const { t } = useLingui();
  const categoryNames = useCategoryNames();
  return (
    <div className="flex flex-col gap-4 px-4 pb-4">
      <p className="text-xl font-bold">{categoryNames[point.category]}</p>
      {point.hours ? (
        <dl className="grid grid-cols-[4.5rem_1fr] gap-x-3 border-y border-line/40 py-2 text-lg leading-7">
          <dt className="text-muted">{t`時間`}</dt>
          <dd className="min-w-0 break-words"><Hours text={point.hours} /></dd>
        </dl>
      ) : null}
      {point.description ? (
        <div className="whitespace-pre-line text-lg leading-8">
          <RichText text={point.description} />
        </div>
      ) : null}
      {point.directory ? (
        <Link href={`/places/${point.id}`} className={buttonStyle("secondary", "md", "flex")}>
          {t`詳しく見る`}
        </Link>
      ) : null}
    </div>
  );
}

function StopPanel({
  route,
  stop,
  showNumber,
  locale,
  loginHref,
  stampMock,
}: {
  route: MapScreenRoute;
  stop: MapScreenStop;
  /** False when the stop was opened from the sutra mound pins: the course's numbering means nothing there. */
  showNumber: boolean;
  locale: string;
  loginHref: string;
  stampMock?: StampMock;
}) {
  const { t } = useLingui();
  const source = stop.stampSource ?? { spotId: stop.id, status: stop.status };
  return (
    <div className="flex flex-col gap-5 px-4">
      {/* The same pieces as the stop's own page (SpotSheet) and the course map's card (StopCard). */}
      <div className="-mx-4">
        <StatusBanner status={stop.status} noteJa={stop.statusNoteJa} noteEn={stop.statusNoteEn} updatedAt={stop.statusUpdatedAt} locale={locale} stampOpen={source.status !== "closed"} />
      </div>

      {route.draft ? <DraftPositionNote /> : null}

      {stop.description ? (
        <div className="whitespace-pre-line text-lg leading-8">
          <RichText text={stop.description} />
        </div>
      ) : null}

      {stop.noStamp ? (
        <NoStampChip className="self-start" />
      ) : (
        <>
          <StampCard stamped={stop.stamped === true} number={showNumber ? (stop.order ?? undefined) : undefined} />
          <StampHere
            spotId={stop.id}
            statusSpotId={source.spotId}
            status={source.status}
            alsoHere={stop.alsoHere}
            alreadyStamped={stop.stamped === true}
            loginHref={loginHref}
            mock={stampMock}
            inSheet
            progress={route.stops ? { rallyName: route.name, place: stop.name, before: route.stops.filter((s) => !s.noStamp && s.stamped === true).length, total: route.stops.filter((s) => !s.noStamp).length } : undefined}
          />
        </>
      )}

      <Link href={stop.href} className={linkButton}>
        {t`スポット詳細を見る`}
      </Link>
    </div>
  );
}
