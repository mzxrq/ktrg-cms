// Walks without a phone (docs/navigation-v3-plan.md, N3-1): made-up fixes along a line, and a replay that feeds them
// through the real navigation controller with a fake clock, so guidance can be tested at a desk. Also a simulated GPS for
// the browser (dev and Preview only, see NavigationProvider). Nothing here is sent or stored anywhere.

import { createNavigationController, type NavSnapshot } from "./controller";
import { cumulativeDistances, pointAlong, type LinePoint } from "./geometry";
import type { GeoApi, VisibilityApi } from "./position-watcher";
import type { NavModel } from "./session";
import { emptyCueMemory, nextCue, type Cue } from "./voice";

export interface SimFix {
  lat: number;
  lng: number;
  accuracyM: number;
  /** Milliseconds from the start of the walk. */
  tMs: number;
}

/** The same random numbers for the same seed (mulberry32), so a noisy walk is repeatable in a test. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const M_PER_DEG = 111_320;

/** The point `alongM` metres along the line, moved up to `noiseM` metres in a random direction (GPS error). */
function fixAt(line: readonly LinePoint[], cum: readonly number[], alongM: number, noiseM: number, rand: () => number): { lat: number; lng: number } {
  const total = cum[cum.length - 1] ?? 0;
  const p = pointAlong(line, cum, Math.min(Math.max(alongM, 0), total))!;
  if (noiseM <= 0) return p;
  const r = noiseM * Math.sqrt(rand());
  const a = rand() * 2 * Math.PI;
  return { lat: p.lat + (r * Math.cos(a)) / M_PER_DEG, lng: p.lng + (r * Math.sin(a)) / (M_PER_DEG * Math.cos((p.lat * Math.PI) / 180)) };
}

export interface WalkOptions {
  /** Metres a second; negative walks the line backwards. A walker is about 1.2. */
  speedMps?: number;
  /** Seconds between fixes (the watcher takes at most one per 3 s). */
  everyS?: number;
  /** Largest GPS error in metres. */
  noiseM?: number;
  /** The accuracy the phone reports for each fix. */
  accuracyM?: number;
  /** Where on the line the walk starts, in metres; the end by default when walking backwards. */
  fromM?: number;
  /** Where it ends; the other end of the line by default. */
  toM?: number;
  seed?: number;
}

/** Fixes of a walk along the line, from `fromM` to `toM`. */
export function walkAlong(line: readonly LinePoint[], opts: WalkOptions = {}): SimFix[] {
  const cum = cumulativeDistances(line);
  const total = cum[cum.length - 1] ?? 0;
  const speed = opts.speedMps ?? 1.2;
  const every = opts.everyS ?? 5;
  const from = opts.fromM ?? (speed < 0 ? total : 0);
  const to = opts.toM ?? (speed < 0 ? 0 : total);
  const rand = seededRandom(opts.seed ?? 1);
  const fixes: SimFix[] = [];
  for (let i = 0; ; i++) {
    const along = from + speed * every * i;
    const done = speed < 0 ? along <= to : along >= to;
    fixes.push({ ...fixAt(line, cum, done ? to : along, opts.noiseM ?? 0, rand), accuracyM: opts.accuracyM ?? 10, tMs: i * every * 1000 });
    if (done || speed === 0) break;
  }
  return fixes;
}

export interface ReplayFrame {
  tMs: number;
  snapshot: NavSnapshot;
  /** What the voice would say after this fix (voice.ts), if anything. */
  cue: Cue | null;
}

export interface ReplayResult {
  frames: ReplayFrame[];
  /** Stops stamped during the walk, in order (with `stampOnArrival`). */
  stamped: string[];
}

/**
 * Feeds the fixes through the real controller, one after another, with the clock at each fix's time. With
 * `stampOnArrival`, the walker presses the stamp as soon as the stop's area is reached (the server is not asked).
 */
export async function replay(model: NavModel, fixes: readonly SimFix[], opts: { stamped?: Iterable<string>; stampOnArrival?: boolean } = {}): Promise<ReplayResult> {
  let deliver: Parameters<GeoApi["watchPosition"]>[0] | null = null;
  const geo: GeoApi = {
    watchPosition(ok) {
      deliver = ok;
      return 1;
    },
    clearWatch() {},
  };
  const doc: VisibilityApi = { hidden: false, addEventListener() {}, removeEventListener() {} };
  let now = 0;
  const c = createNavigationController({ model, geo, doc, now: () => now, loadStamps: async () => new Set(opts.stamped ?? []), onChange: () => {} });
  await c.start();

  const frames: ReplayFrame[] = [];
  const stamped: string[] = [];
  let mem = emptyCueMemory();
  for (const fix of fixes) {
    now = fix.tMs;
    deliver!({ coords: { latitude: fix.lat, longitude: fix.lng, accuracy: fix.accuracyM } });
    const said = nextCue(mem, c.snapshot.state);
    mem = said.mem;
    frames.push({ tMs: fix.tMs, snapshot: c.snapshot, cue: said.cue });
    const st = c.snapshot.state;
    if (opts.stampOnArrival && st.inRadius && st.targetId) {
      stamped.push(st.targetId);
      c.markStamped(st.targetId);
    }
  }
  c.stop();
  return { frames, stamped };
}

/**
 * A GPS that walks the line by itself, for trying navigation on a desk (`?navsim=1`, dev and Preview only). The walk goes
 * on while the page is hidden, like a real walker; the watcher still pauses and resumes as usual.
 */
export function simulatedGeo(line: readonly LinePoint[], opts: WalkOptions = {}, clock: () => number = () => Date.now()): GeoApi {
  const cum = cumulativeDistances(line);
  const total = cum[cum.length - 1] ?? 0;
  const speed = opts.speedMps ?? 1.2;
  const from = opts.fromM ?? (speed < 0 ? total : 0);
  const rand = seededRandom(opts.seed ?? Date.now());
  let startedAt: number | null = null;
  const timers = new Map<number, ReturnType<typeof setInterval>>();
  let nextId = 1;
  return {
    watchPosition(ok) {
      startedAt ??= clock();
      const id = nextId++;
      const tick = () => {
        const along = from + (speed * (clock() - startedAt!)) / 1000;
        const p = fixAt(line, cum, along, opts.noiseM ?? 8, rand);
        ok({ coords: { latitude: p.lat, longitude: p.lng, accuracy: opts.accuracyM ?? 10 } });
      };
      tick();
      timers.set(id, setInterval(tick, 1000));
      return id;
    },
    clearWatch(id) {
      clearInterval(timers.get(id));
      timers.delete(id);
    },
  };
}

/** The simulator's settings from the address (`?navsim=1&speed=1.2&noise=8&from=0`), or null when it is not asked for. */
export function simOptions(search: string): WalkOptions | null {
  const q = new URLSearchParams(search);
  if (!q.has("navsim")) return null;
  const num = (k: string) => {
    const v = q.get(k);
    const n = v === null || v === "" ? NaN : Number(v);
    return Number.isFinite(n) ? n : undefined;
  };
  return { speedMps: num("speed"), noiseM: num("noise"), fromM: num("from"), accuracyM: num("accuracy") };
}
