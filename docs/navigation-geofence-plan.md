# Navigation Geofence Area Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Status: **built** (2026-12-03) on `feat/nav-geofence`. Changed after review: instead of reloading the stamps after a press (Task 2), navigation marks every place the server's answer names. Not yet checked by eye in a browser or on a phone.

**Goal:** While navigating, draw the target stop's stamp area on the map, with **the radius saved in the CMS** (`spots.radius_m`, 「スタンプ獲得範囲（m）」), where the server really checks it, and change its look when the visitor is inside.

"Geofence" here does **not** mean background geofencing (a PWA cannot do it; position is read only while the screen is on). It adds no new "entered" event: `inRadius` (`apps/web/src/lib/navigation/session.ts:216`) already drives the arrival strip and the stamp button.

**Architecture:** Carry each stop's stamp position and radius from the database through the public API into the navigation model, then draw a metre-accurate polygon from that model as one more GeoJSON source on `MapScreenCanvas`. One API change: the public `stampFrom` gains `radiusM`. No database change, no new dependency.

**Tech Stack:** Bun + Elysia, Next.js 16, TypeScript strict, MapLibre GL JS, `bun test`.

**Spec:** none; the user's two requests ("add geofencing area on navigation UI"; "the radius must come from the database we manage in the CMS, not a new value") plus the decisions below.

## What the code does today

| Fact | Where |
|---|---|
| The CMS saves the radius per place (10 to 1000 m on the slider) | `components/admin/PlacePanel.tsx:237-240`, `apps/api/src/db/schema/trail.ts:165` |
| The server checks a stamp with that radius | `apps/api/src/stamps/stamp-service.ts:67` |
| The public API already sends `radiusM`; the web drops it | `lib/api-content.ts` (`spotListItemFromApi`, `routePointFromApi`) |
| **The map's navigation uses a fixed 50 m instead** | `lib/navigation/input.ts:20-29` |
| **遥拝 places: the server checks at the waypoint, navigation heads for the mound** | `apps/api/src/stamps/stamp-store.ts:16-29`, `app/(public)/map/page.tsx` |
| Nothing about the range is drawn on the map | `components/map/MapScreenCanvas.tsx` |

Paths without a prefix are under `apps/web/src`. The two bold rows are existing bugs; drawing before fixing them would show a wrong area.

## Decisions for you

| # | Question | This plan assumes | Other choice |
|---|---|---|---|
| 1 | Which circles? | The **current target only** | Every unstamped stop (faint), target emphasised |
| 2 | Fix 遥拝 places? | **Yes, ルート外 places with a 遥拝場所** | Also closed on-trail places with a 閉鎖時のスタンプ地点 (navigation skips them today) |
| 3 | When does the circle look "inside"? | Same as the stamp button, which stays up to 20 m past the edge (`STAY_IN_M`, an existing value in the code). The circle itself is drawn at exactly the CMS radius | Strictly inside the drawn edge |
| 4 | "あと N m" to the edge in the banner? | **No** | Add it (new ja/en strings) |
| 5 | GPS accuracy circle around the visitor? | **No** | Add it |

## Global Constraints

- **The radius comes only from the database.** No default, fallback or constant radius in the web app; `MAP_STOP_RADIUS_M` is deleted. A stop whose radius is unknown (only the development sample content) gets no circle and is not a navigation target.
- No new library (no turf). MapLibre only, no Mapbox-only features.
- No new colour: map literals `#cc6256`, `#8e2a21`, `#14532d`.
- Colour is not the only signal (the arrival strip and stamp button say "inside" in words).
- Coordinates are never logged, stored or sent; this feature adds no request that carries them.
- The server alone decides a stamp. The circle is a guide.
- No new UI strings (unless decision 4 or 5 changes).
- Branch `feat/nav-geofence` off the latest `main`; add specific paths; **no attribution lines**; never push to `main` or merge.
- If `bun` is not on PATH, use `~/.bun/bin/bun` from Git Bash.

## Review Focus

1. A CMS radius of 20 m or 300 m: the circle and the stamp button both use it (Task 1).
2. A 遥拝 place: circle, distance and button are at the waypoint with the waypoint's radius (Task 2).
3. A 遥拝 place listed early in the walk whose waypoint is late on the line must not break the other stops' line guidance (Task 2).
4. One press that stamps several places sharing a waypoint: the others are not offered again (Task 2).
5. The circle moves when the target changes and goes away when navigation ends, when far from the course, or when nothing is left (Task 3); it returns after a map style rebuild (Task 3, by hand).

---

### Task 1: Each stop uses the radius saved in the CMS

**Files:**
- Modify: `lib/content.ts`, `lib/api-content.ts`, `lib/map-screen.ts`, `app/(public)/map/page.tsx`, `lib/navigation/input.ts`, `components/navigation/NavigationHud.tsx`
- Test: create `lib/navigation/input.test.ts`

**Interfaces:**
- Produces: `SpotListItem.radiusM?: number`, `RoutePoint.radiusM?: number` (absent only in sample content); `MapScreenStop.stampAt?: { lat: number; lng: number; radiusM: number; offOrder?: true }`.
- Rule: a navigation stop is a `MapScreenStop` with `!noStamp && stampAt`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test } from "bun:test";
import { modelFromMapRoute } from "./input";
import type { MapScreenStop } from "../map-screen";

const stop = (over: Partial<MapScreenStop> = {}) => ({ id: "a", position: { lat: 34.3, lng: 135.1 }, status: "open", ...over }) as MapScreenStop;
const stops = (s: MapScreenStop) => modelFromMapRoute({ line: null, stops: [s], farDistanceM: null }).stops;

describe("the stamp area comes from the saved radius", () => {
  test("position and radius from stampAt", () => {
    expect(stops(stop({ stampAt: { lat: 34.31, lng: 135.11, radiusM: 300 } }))[0]).toMatchObject({ lat: 34.31, lng: 135.11, radiusM: 300 });
  });
  test("no saved radius: not a navigation stop, no value is made up", () => {
    expect(stops(stop())).toEqual([]);
  });
});
```

- [ ] **Step 2:** In `apps/web` run `bun test src/lib/navigation/input.test.ts`. Expected: FAIL (radius 50, and a stop where none is expected).
- [ ] **Step 3: Implement.**
  - Add the fields. Both converters keep `radiusM`.
  - `page.tsx`: for `t.type === "stamp"` with `item.radiusM !== undefined`, set `stampAt` from the item's own position and radius.
  - `modelFromMapRoute`: keep only stops with `stampAt`; take `lat`, `lng`, `radiusM` from it. Delete `MAP_STOP_RADIUS_M` and its `shortcut:` comment.
  - `NavigationHud.tsx`: the two filters in `beginNavigation` and `NavigationStart` become `!s.noStamp && s.stampAt`, so names, counts and the model agree.
- [ ] **Step 4:** Run `bun test` and `bun run typecheck` in `apps/web`. Expected: PASS. Where a `toEqual` now sees `radiusM`, add the fixture's value to the expectation.
- [ ] **Step 5: Commit** `fix(web): navigation uses each place's saved stamp radius`

### Task 2: A 遥拝 place is guided to its stamp waypoint

**Files:**
- Modify: `apps/api/src/content/content-service.ts` (`PublicSpot.stampFrom` ~line 51, `stampFromOf` ~line 243), `lib/api-content-types.ts:113`, `lib/content.ts` (both `stampFrom` types), `lib/api-content.ts` (both converters), `lib/stamp-point.ts`, `app/(public)/map/page.tsx`, `lib/navigation/input.ts`, `lib/navigation/session.ts`, `lib/navigation/controller.ts`
- Test: `apps/api/src/content/content-service.test.ts:253`, `lib/stamp-point.test.ts`, `lib/navigation/session.test.ts`, `lib/navigation/controller.test.ts`

**Interfaces:**
- API: `stampFrom` gains `radiusM: number` (the waypoint row's `radiusM`). The web keeps `position` and `radiusM` on its `stampFrom`.
- `NavStop.offOrder?: true`.
- Produces:

```ts
export function stampAtOf(spot: {
  position: { lat: number; lng: number } | null;
  radiusM?: number;
  detached?: boolean;
  stampFrom?: { position?: { lat: number; lng: number }; radiusM?: number };
}): { lat: number; lng: number; radiusM: number; offOrder?: true } | null;
```

A ルート外 place **without** a 遥拝場所 is valid and is stamped at its own position, as the server does.

- [ ] **Step 1: API test first.** Add `radiusM: <the waypoint's saved radius>` to the `toEqual` at `content-service.test.ts:253`. Run `bun test src/content` in `apps/api`: FAIL. Add the field to the type and `stampFromOf`: PASS.
- [ ] **Step 2: Write the failing web tests** in `stamp-point.test.ts`

```ts
const own = { position: { lat: 1, lng: 2 }, radiusM: 40 };
const stampFrom = { position: { lat: 3, lng: 4 }, radiusM: 200 };

test("a 遥拝 place is stamped at its waypoint, with the waypoint's saved radius", () => {
  expect(stampAtOf({ ...own, detached: true, stampFrom })).toEqual({ lat: 3, lng: 4, radiusM: 200, offOrder: true });
});
test("an on-trail place with a closure waypoint keeps its own", () => {
  expect(stampAtOf({ ...own, stampFrom })).toEqual({ lat: 1, lng: 2, radiusM: 40 });
});
test("ルート外 with no waypoint keeps its own", () => {
  expect(stampAtOf({ ...own, detached: true })).toEqual({ lat: 1, lng: 2, radiusM: 40 });
});
test("no position or no saved radius: nothing", () => {
  expect(stampAtOf({ position: null, radiusM: 40 })).toBeNull();
  expect(stampAtOf({ position: { lat: 1, lng: 2 } })).toBeNull();
});
```

- [ ] **Step 3: Write the failing order test** in `session.test.ts` (uses its `line` and `stops`)

```ts
test("a stop redirected out of walking order does not disturb the others", () => {
  const redirected: NavStop = { id: "m", lat: LAT, lng: 135.009, radiusM: 50, offOrder: true };
  const m = buildModel(line, [redirected, ...stops]);
  expect(m.stopAlongM.slice(1)).toEqual(buildModel(line, stops).stopAlongM);
  expect(m.stopAlongM[0]).not.toBeNull(); // still guided along the line to its waypoint
});
```

- [ ] **Step 4: Write the failing shared-stamp test** in `controller.test.ts`

```ts
test("places stamped by the same press are not offered again", async () => {
  const server = new Set<string>();
  const s = setup(server);
  await s.c.start();
  s.walk(135.003);
  server.add("a").add("b"); // one press stamped both
  s.c.markStamped("a");
  await new Promise((r) => setTimeout(r, 0));
  expect(s.c.snapshot.state.targetId).toBe("c");
});
```

- [ ] **Step 5:** Run the three test files. Expected: FAIL.
- [ ] **Step 6: Implement.**
  - `stampAtOf`; `page.tsx` uses it for `stampAt` (replacing Task 1's own-position line). The map pin stays on the mound.
  - `input.ts` passes `offOrder` into `NavStop`.
  - `buildModel`: cut legs over the stops without `offOrder`; an `offOrder` stop's along-distance is a plain `projectOnLine`, or null if farther than `STOP_MAX_OFF_LINE_M`. `stopAlongM` stays indexed like `stops`.
  - `controller.markStamped`: after the immediate update, also `loadStamps()` and **add** what it returns (never remove, so a stale answer cannot undo the stamp), if the session is still alive; then recompute the state.
- [ ] **Step 7:** From the repo root run `bun run typecheck && bun run test`. Expected: PASS, including all of `controller.test.ts`.
- [ ] **Step 8: Commit** `fix(web): navigation guides a 遥拝 place to its stamp waypoint`

### Task 3: Draw the area

**Files:**
- Modify: `lib/map-screen.ts`, `components/map/MapScreen.tsx` (~line 315), `components/map/MapScreenCanvas.tsx`
- Test: `lib/map-screen.test.ts`

**Interfaces** (in `map-screen.ts`):

```ts
export interface Fence { lat: number; lng: number; radiusM: number; inside: boolean }
export function circleRing(center: Position, radiusM: number, steps = 64): Position[]; // closed: first point repeated
export function fenceOf(
  stops: readonly { id: string; lat: number; lng: number; radiusM: number }[],
  state: { targetId: string | null; inRadius: boolean; far: boolean } | null,
): Fence | null;
export function fenceData(fence: Fence | null): { type: "FeatureCollection"; features: { type: "Feature"; properties: { inside: boolean }; geometry: { type: "Polygon"; coordinates: [number, number][][] } }[] };
```

A MapLibre `circle` layer is sized in pixels, so it cannot show metres; hence a polygon.

- [ ] **Step 1: Write the failing tests** (import `distanceM` from `./navigation/geometry`)

```ts
const center = { lat: 34.4, lng: 135.5 };
const stops = [{ id: "a", ...center, radiusM: 300 }];

test("every point of the ring is the radius away, and the ring is closed", () => {
  for (const r of [10, 300, 1000]) {
    const ring = circleRing(center, r);
    expect(ring).toHaveLength(65);
    expect(ring[64]).toEqual(ring[0]!);
    for (const p of ring) expect(Math.abs(distanceM(center, p) - r)).toBeLessThan(r * 0.01);
  }
});
test("the fence is the target's, with its radius, and says whether the visitor is in it", () => {
  expect(fenceOf(stops, { targetId: "a", inRadius: true, far: false })).toEqual({ ...center, radiusM: 300, inside: true });
});
test("no fence without a session, a target, or when far from the course", () => {
  expect(fenceOf(stops, null)).toBeNull();
  expect(fenceOf(stops, { targetId: null, inRadius: false, far: false })).toBeNull();
  expect(fenceOf(stops, { targetId: "a", inRadius: false, far: true })).toBeNull();
  expect(fenceData(null).features).toEqual([]);
});
```

- [ ] **Step 2:** Run `bun test src/lib/map-screen.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the three functions beside `rectangleRing`, with the same degrees-per-metre maths as `halfSpan`.
- [ ] **Step 4: Wire it.**
  - `MapScreen`: `fence={fenceOf(nav.session?.model.stops ?? [], nav.session?.snapshot.state ?? null)}`.
  - `MapScreenCanvas`: prop `fence?: Fence | null`; constant `FENCE = "nav-fence"`. In `start()`, **after the `AREAS` layers and before `SIDE`** (route lines draw on top), add the source, a `fill` layer and a `line` layer:
    - fill `#cc6256`, opacity `["case", ["get", "inside"], 0.22, 0.1]`
    - line colour `["case", ["get", "inside"], "#14532d", "#8e2a21"]`, width `["case", ["get", "inside"], 4, 2]`
    - each literal carries the file's "(light: the map stays light)" comment
  - Set the data in an effect shaped like the `GUIDE` one, depending on `[ready, fence?.lat, fence?.lng, fence?.radiusM, fence?.inside, mapGen]`.
- [ ] **Step 5:** From the repo root run `bun run typecheck && bun run lint && bun run test`. Expected: PASS.
- [ ] **Step 6: Check by eye** on your own ports (web 3201, API 3301) against the **local database**, with the browser's position override. Set a place to 20 m and then 300 m in the admin and reload the map: the circle follows. Also check: inside look, light and dark page; moves after a stamp; gone after ナビを終了; returns after a style rebuild.
- [ ] **Step 7: Commit** `feat(web): show the stamp area while navigating`

### Task 4: Docs and pull request

**Files:** `CLAUDE.md`, `decisions-log.md`

- [ ] **Step 1:** In `CLAUDE.md`, replace "Map stops have no radius yet: 50 m is assumed…" with the new behaviour. Add a decisions-log row with the answers to "Decisions for you". (`docs/system-guide.md`, which `CLAUDE.md` names, is not in the repository; only `docs/system-guide.pdf` is. Ask before creating it.)
- [ ] **Step 2:** Push and open a pull request only when the user asks. `Closes #N` needs an issue number from the user, if there is one. Do not merge.

## Known limits

- A stamp pressed with no signal has no server answer yet, so other places sharing its stamp point are offered until it is sent (pressing again is harmless).
- A radius changed in the CMS shows after the map page reloads and navigation starts again; a running navigation keeps the old one.
- If a 遥拝 waypoint is still a draft or its position unchecked, the public API sends no `stampFrom`: the circle sits at the mound and the server answers `not_found`. Navigation heads there today too.
- A 遥拝 place keeps its own status in navigation: if only its waypoint closes, the circle still shows and the server refuses with its closed message.
- A closed on-trail place with a 閉鎖時のスタンプ地点 is still skipped (decision 2).
- With development sample content (no saved radius) navigation has no stops.
- The banner names the mound while the circle sits at the waypoint.
- The course page's map (`TrailMap`) has no navigation and gets no circle.
- Real GPS behaviour at a small radius or under tree cover needs a real phone over HTTPS (Android and iPhone).
