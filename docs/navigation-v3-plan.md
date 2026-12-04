# Plan: navigation v3 (make the walk itself better)

Status: **plan only** (2026-12-04). No app code until the user says go. Builds on `docs/navigation-plan.md` (v1),
`docs/navigation-transit-plan.md`, `docs/navigation-geofence-plan.md` and `docs/navigation-v2-plan.md` (v2: dialog shape,
Android insets, arrival strip, compass, wake lock, target sheet; all built 2026-11-16).
The user allowed going beyond CLAUDE.md for this plan (except the attribution rule); every item that does is marked
**[beyond CLAUDE.md]** and answered under "Answers".

v2 fixed the *screens*. v3 is about the *guidance*: numbers a walker can trust, cues at the places where a choice is
made, a map that shows where you are without jitter, and safety on a mountain trail. All new visitor text is 相談 first
(memory: ask before wording); the Japanese below is placeholder only.

## The bug in the screenshot: 「3時間false分」

`apps/web/src/components/navigation/NavigationHud.tsx:344`:

```ts
const mins = (m: number) => (m < 60 ? t`${m}分` : t`${Math.floor(m / 60)}時間${m % 60 === 0}分`);
```

`${m % 60 === 0}` is a comparison, so it prints `true`/`false` instead of the minutes. Any time of an hour or more
shows it (残り and 次まで). TypeScript allows a boolean inside a template, and no test covers the formatting.

**Fix (slice N3-0):** one shared duration text, used by every screen. Three copies of the same "h時間m分" rule exist today
(`NavigationHud.tsx:344`, `RouteStats.tsx:43`, `JourneyFacts.tsx:15`), and `lib/rally-journey.ts` already has
`walkTime()` that splits minutes. Make one `durationText(minutes)` next to `walkTime` (whole hours drop 「0分」:
「3時間」, else 「3時間27分」), call it from all three, test it in `lib/` (memory: tests must not load the Lingui macro, so the
test covers the split and the screen passes the words). Also check whether typed ESLint's
`restrict-template-expressions` can be turned on for `t` templates; if it skips tagged templates, the test is the guard.

## What is weak today (from the code, 2026-12-04)

| # | Weakness | Where | Why it matters on the trail |
|---|---|---|---|
| W1 | Times use a flat 50 m/min (3 km/h) and ignore the climb | `lib/navigation/progress.ts` `WALK_M_PER_MIN` (its own `shortcut:` note says so) | 10.3 km of Katsuragi ridge is not 3 h 27 min. The course page uses `lib/admin/walk-time.ts` (`estimateWalkMinutes(km, climb)`, Navivi's rule), so **the course page and the navigation disagree** about the same stretch |
| W2 | Turns are read from the line's shape only (35° over ±20 m) | `lib/navigation/geometry.ts` `nextTurn` | On a mountain path every switchback is "turn left/right" where there is no choice; the real choice (a 分岐) gets the same weight as a bend. The admin already has `turn` and `danger` waypoint kinds with notes (`spotKinds` in `apps/api/src/db/schema/trail.ts`); **navigation never reads them** |
| W3 | No "wrong way" cue on the line | `session.ts` | Joining the trail and walking the wrong direction only shows a growing distance; the passed-stop prompt fires only after passing a stop |
| W4 | The dot is the raw fix every 3 s, eased 600 ms; no accuracy halo; no snap to the trail | `MapScreenCanvas.tsx` 372-443 | Under trees the dot jumps off the path and back; the walker cannot tell a 10 m fix from a 90 m one |
| W5 | The line does not show walked vs. ahead | `useRouteLine.ts` | "How much is left" is a number only |
| W6 | No daylight awareness | none | The most common real mountain risk is being out after dark; the app knows the time left and could warn |
| W7 | Camera puts the walker in the centre at zoom ≥ 16 regardless of speed or the next turn | `MapScreenCanvas.tsx` 433-443 | Half the screen shows what is behind |
| W8 | No way to test guidance without walking | tests are unit only | Every change needs a phone on the trail (memory: user tests after deploy, no Android device for some checks) |
| W9 | Ridden stretches (ferry to 友ヶ島, bus) are walked in the times | `progress.ts` vs. `lib/leg-times.ts` (`RideMode`, typed minutes) | Course #1 starts with a ferry |

## Principles

1. **Guide at decisions, stay quiet between them.** A walker on a single path needs nothing but "道なり". Speak, vibrate
   and show big only at a 分岐, a danger, a stop, or when going wrong.
2. **One number, one rule.** A time or distance shown in navigation is computed by the same function as the course page.
3. **Honest about the signal.** Show how good the position is; never pretend precision.
4. **Testable at a desk.** Every guidance rule can be replayed from a recorded or drawn walk.

## Slices (one PR each, in this order; never stacked)

### N3-0 Fix 「false分」 (small)
As above. Done when: one `durationText`, three callers, a test, catalogs extracted.

### N3-1 Walk replay and simulator (engineering first) **[beyond CLAUDE.md]**
The rest is risky without it (W8).
- **Replay tests:** `lib/navigation/replay.ts` feeds a list of fixes (from a GPX file or a drawn line plus noise) through
  `createNavigationController` with a fake clock and returns the list of snapshots and voice cues. Fixture walks per
  course shape: on the line, joining mid-way, wrong direction, a switchback section, under-tree jitter (±40 m),
  passing a stop, a 遥拝 stop, going far and coming back.
- **Simulator on the real map (dev and Preview only, like `NEXT_PUBLIC_PREVIEW_LOCALES`):** `?navsim=1` replaces the
  `GeoApi` given to the controller with one that walks the course line at a chosen speed, with a noise slider and a
  "drop signal" button. The controller already takes `geo` as a dependency, so no engine change.
- **Recording a real walk (user's answer pending, Q2):** a switch that keeps the fixes on the phone and lets the tester
  download them as GPX for a fixture. Coordinates stay on the device and leave only by the tester's own download.
  The user wants it on their phone only: proposed gate = **admin role + an off-by-default switch on that device**
  (not an email in code or env: that would put PII in the repo). Never sent to the server.

### N3-2 Times you can trust (W1, W9)
- Remaining time = `estimateWalkMinutes` on the **remaining part of the line** (length and climb from the course line's
  elevations, like `legTime`), ridden stretches use their typed minutes (`timesFromPrevious`' `rides`). Off the line,
  keep the flat pace for the straight/path part only.
- **Learn the walker's pace on this walk:** after 15 min of moving (speed > 1 km/h between fixes), scale the estimate by
  the walker's ratio to the estimate on the stretch already walked, clamped 0.6x-1.6x; in memory only, dropped on stop.
- Round like a person: under an hour to 1 min, above to 5 min, with 約. The clock time 「9:27ごろ着」 stays.
- One function in `lib/navigation/progress.ts`, tested with replay fixtures; the course page and navigation then
  show the same time for the same stretch (test: same input, same minutes).

### N3-3 Cues at the right places (W2, W3)
- **分岐 from the data:** `turn` waypoints on the course (already entered by the admin, with a JA/EN note) become the
  main cue: 「100m先 分岐」 then at 30 m 「分岐を右へ ○○方面」 (direction from the line's bearing at the point, words from
  its note). Voice and a vibration pattern (Android) at each.
- **Shape turns, smarter (the main cue for now: only one `turn` waypoint exists, some courses have none; 2026-12-04):**
  on the course line, slight bends are never announced; a run of alternating left/right turns within ~150 m is a
  switchback section and is announced once (「つづら折り」, wording 相談), not turn by turn; a single sharp turn (≥ 90°) outside
  such a run is still announced. A `turn` waypoint within 40 m always wins. On a walking path from ORS (roads), keep
  today's shape turns. The team adds 分岐 waypoints over time (content pass, not blocking).
- **Danger ahead:** a `danger` waypoint within 150 m ahead shows a caution row (graphic `caution` colour, its note) and
  speaks once.
- **Wrong way:** on the line, `alongM` moving away from the target for 50 m in a row (and not at a stop) shows
  「逆方向です」 with a U-turn sign, spoken once; cleared after 20 m toward the target.
- **Admin side** (memory: visitor content editable in admin): the map editor's waypoint list already sets 種類 via
  `WaypointTypeFields`; add a short 案内文 field for `turn`/`danger` only if the existing note is not enough (decide
  with the user after checking how many 分岐 exist on the 19 courses).
- `voice.ts` gets the new cue kinds; `nextCue` keeps one-per-key memory so nothing repeats.

### N3-4 A calm, honest position on the map (W4, W5, W7)
- **Accuracy halo:** a circle layer of the fix's accuracy radius under the dot (GeoJSON circle, like `FENCE`).
- **Snap for display only:** while `mode === "line"` and accuracy ≤ 30 m, draw the dot at the projected point on the
  line (`pointAlong(alongM)`); the engine keeps the real fix. Off the line, the real fix.
- **Smooth motion:** move the dot between fixes over the 3 s interval (linear, one rAF loop, off at motion level Off).
- **Heading cone:** the compass heading as a soft wedge on the dot (like Google Maps' beam), separate from today's
  arrow to the next stop; the arrow stays.
- **Walked and ahead:** the course line from the start of this walk's `alongM` range to now drawn faint, ahead full;
  in memory only.
- **Look-ahead camera:** walker in the lower third when heading-up (padding top larger), zoom 17 near a 分岐 or stop
  (< 150 m), 16 otherwise.

### N3-5 Daylight warning (W6) **[beyond CLAUDE.md]**
- Sunset for the walker's area and date from the NOAA solar equations on the device (no API, no network, no new
  library, about 1 min accurate), tested against 国立天文台 暦計算室 sunset tables for Osaka. Ridges and forest get dark
  before the flat-ground sunset: hence the 30 min margin.
- When the remaining time (N3-2) would end after sunset minus 30 min, a caution row: 「日没（17:02）までに歩き終えない
  見込みです」 with the nearest exit (a `bus_stop`/`station`/`parking` waypoint ahead or behind) if one is known.
  Shown once at start and again when it first becomes true; never blocks.

### N3-6 Dropped (2026-12-04)
The 「現在地を伝える」 card: Japanese carriers already send the phone's GPS position with a 119/110 call, so the card would
only add course context (between which stops, km along). Too little for a new screen; kept as an idea only.

### N3-7 Signal-free walking (Phase B, after the offline pack)
- Navigation already works from the saved line with no network except paths. With the offline pack: corridor tiles in
  Cache Storage, a 「圏外」 chip with the last-sync age, and the path request skipped silently (straight guidance).
  Depends on the Phase B offline pack; listed here so the guidance rules (N3-3) are written to work offline from day one
  (they read only the course model).

## Not in this plan (and why)

- Background tracking or lock-screen guidance: browsers stop location on lock (iOS especially). Unchanged; the honest
  answer stays "keep the screen on" (wake lock exists).
- Our own routing engine or a paid router: ORS for off-line paths stays.
- A sensor-fusion filter (Kalman) on the raw fixes: snap-for-display plus the existing hysteresis gives most of the
  benefit; revisit only if replay fixtures show the engine itself jumping.

## Answers (user, 2026-12-04)

- **Q1 order:** OK. N3-0 built first on its own branch.
- **Q2 walk recording:** thinking it over; wants it on their phone only (proposed gate above). Open.
- **Q3 daylight warning:** yes. Sunset is computed on the phone (see N3-5).
- **Q4 emergency card:** dropped (see N3-6).
- **Q5 分岐 waypoints:** only one today, some courses have none: shape turns stay the main cue (N3-3 changed).

## Testing (each slice)

Replay fixtures (N3-1) in `bun run test`; then the simulator on Preview for desktop, and on the trail: iPhone Safari and
the installed app, Android Chrome; smallest screen (360 × 640) and largest text size; voice on and off.
