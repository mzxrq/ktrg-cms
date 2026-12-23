// Spoken and felt cues for a navigation session (docs/navigation-plan.md, N5). Pure: which cue comes next from the
// state (once per turn, once per departure, once per arrival), and its words in ja and en. The browser's own
// speechSynthesis and vibration do the rest (NavigationHud). Off by default; no audio files, no library.

import type { Ahead } from "./guide";
import type { NavState } from "./session";

export type Cue = { kind: "soon"; inM: number; turn: Ahead["kind"]; name?: string } | { kind: "now"; turn: Ahead["kind"]; name?: string } | { kind: "wrongWay" } | { kind: "offRoute" } | { kind: "arrived" };

export interface CueMemory {
  /** The turn already announced "in 200 m" / "now", as `targetId:kind`. */
  soonKey: string | null;
  nowKey: string | null;
  /** Metres to the turn at the last fix: a jump up means the turn was passed and the next one is a new turn. */
  lastInM: number | null;
  /** What was said about the course's own marks (guide.ts), so a jumping GPS never repeats one. */
  said: ReadonlySet<string>;
  off: boolean;
  wrong: boolean;
  arrivedAt: string | null;
}

export const emptyCueMemory = (): CueMemory => ({ soonKey: null, nowKey: null, lastInM: null, said: new Set(), off: false, wrong: false, arrivedAt: null });

/** A turn is announced from this far ("soon") and again when it is this close ("now"). */
export const SOON_M = 200;
export const NOW_M = 30;
/** A danger and a stretch of bends are said once, from here. */
export const ONCE_M = 150;
/** A plain corner of the course is said once, from here: about a minute's walk. A named junction is said at SOON_M and at NOW_M. */
export const CORNER_M = 50;

/** The next cue to give for this state, if any, and the memory to carry to the next fix. At most one cue per call. */
export function nextCue(mem: CueMemory, state: NavState): { cue: Cue | null; mem: CueMemory } {
  if (state.targetId === null) return { cue: null, mem: { ...emptyCueMemory(), said: mem.said, off: state.offRoute } };
  let m = { ...mem };

  if (state.offRoute && !m.off) return { cue: { kind: "offRoute" }, mem: { ...m, off: true } };
  if (!state.offRoute) m.off = false;

  if (state.inRadius && m.arrivedAt !== state.targetId) return { cue: { kind: "arrived" }, mem: { ...m, arrivedAt: state.targetId } };
  if (!state.inRadius) m.arrivedAt = null;

  // Walking back over the same stretch, its marks are news again.
  if (state.wrongWay && !m.wrong) return { cue: { kind: "wrongWay" }, mem: { ...m, wrong: true, said: new Set() } };
  if (!state.wrongWay) m.wrong = false;

  const turn = state.turn;
  if (turn?.atM !== undefined) return markCue(m, { ...turn, atM: turn.atM });
  if (!turn || (m.lastInM !== null && turn.inM > m.lastInM + 30)) m = { ...m, soonKey: null, nowKey: null };
  m.lastInM = turn ? turn.inM : null;
  if (!turn) return { cue: null, mem: m };

  const key = `${state.targetId}:${turn.kind}`;
  if (turn.inM <= NOW_M && m.nowKey !== key) return { cue: { kind: "now", turn: turn.kind }, mem: { ...m, nowKey: key, soonKey: key } };
  if (turn.inM <= SOON_M && turn.inM > NOW_M && m.soonKey !== key && m.nowKey !== key) return { cue: { kind: "soon", inM: turn.inM, turn: turn.kind }, mem: { ...m, soonKey: key } };
  return { cue: null, mem: m };
}

/** The cue for one of the course's own marks: said once, and a named junction once more at it. */
function markCue(mem: CueMemory, { kind, inM, atM, name }: Ahead & { atM: number }): { cue: Cue | null; mem: CueMemory } {
  const m = { ...mem, soonKey: null, nowKey: null, lastInM: null };
  const from = kind === "danger" || kind === "winding" ? ONCE_M : name ? SOON_M : CORNER_M;
  const key = `${kind}@${Math.round(atM)}`;
  const say = (cue: Cue, ...keys: string[]) => ({ cue, mem: { ...m, said: new Set([...m.said, ...keys]) } });
  const words = { turn: kind, ...(name ? { name } : {}) };
  if (from === SOON_M && inM <= NOW_M && !m.said.has(`now:${key}`)) return say({ kind: "now", ...words }, `now:${key}`, `soon:${key}`);
  if (inM <= from && !m.said.has(`soon:${key}`)) return say({ kind: "soon", inM, ...words }, `soon:${key}`);
  return { cue: null, mem: m };
}

// shortcut: the spoken words live here as a small ja/en table, not in the Lingui catalogues, because this module is pure
// and runs outside React; add them to the catalogues if a third language is ever spoken.
const TURN: Record<"ja" | "en", Record<Ahead["kind"], string>> = {
  ja: { "slight-left": "やや左へ", left: "左へ", "sharp-left": "大きく左へ", "slight-right": "やや右へ", right: "右へ", "sharp-right": "大きく右へ", "u-turn": "引き返します", junction: "分かれ道です", winding: "曲がり道が続きます", danger: "注意してください" },
  en: { "slight-left": "bear left", left: "turn left", "sharp-left": "turn sharp left", "slight-right": "bear right", right: "turn right", "sharp-right": "turn sharp right", "u-turn": "make a U-turn", junction: "the path divides", winding: "the path winds for a while", danger: "take care" },
};

/** Voice guidance starts on for walkers who said they are 70 or over (the privacy policy says so); they can turn it off. */
export const speaksByDefault = (ageRange: string | null | undefined) => ageRange === "70plus" || ageRange === "70s" || ageRange === "80s" || ageRange === "90plus";

/** What to say for a cue, in the app's language. `name` is the stop's name, said on arrival when known. */
export function cueText(cue: Cue, locale: string, name?: string): string {
  const l = locale === "ja" ? "ja" : "en";
  const ja = l === "ja";
  const note = (words?: string) => (words ? (ja ? `。${words}` : `. ${words}`) : "");
  switch (cue.kind) {
    case "soon": {
      const m = Math.max(50, Math.round(cue.inM / 50) * 50);
      return (ja ? `約${m}メートル先、${TURN.ja[cue.turn]}` : `In about ${m} meters, ${TURN.en[cue.turn]}`) + note(cue.name);
    }
    case "now":
      return (ja ? `まもなく、${TURN.ja[cue.turn]}` : `Now, ${TURN.en[cue.turn]}`) + note(cue.name);
    case "wrongWay":
      return ja ? "反対の方向へ歩いています。引き返してください" : "You are walking the wrong way. Please turn back";
    case "offRoute":
      return ja ? "道からはずれています" : "You are off the trail";
    case "arrived":
      return ja ? `${name ?? "スタンプの場所"}に着きました` : `You have reached ${name ?? "the stamp place"}`;
  }
}

/** The fields of a SpeechSynthesisVoice used to choose one (a plain object in tests). */
export interface VoiceInfo {
  name: string;
  lang: string;
  localService: boolean;
  default?: boolean;
}

// Words in a voice's name that mark the newer, natural-sounding voices of each system: Apple's downloadable "Enhanced" /
// "Premium" and Siri voices, Microsoft's "Natural" ones, and Google's. The plain built-in voices (Kyoko compact, Haruka,
// Ayumi) are the robotic ones.
const NATURAL = /enhanced|premium|natural|neural|siri|google|拡張|高品質/i;
// Voices known to read Japanese place names well, preferred when present.
const GOOD_JA = /o-?ren|kyoko|nanami|keita|otoya|hattori/i;
const GOOD_EN = /samantha|ava|zoe|aria|jenny|guy|daniel|karen/i;

/**
 * The most natural voice for the language. A voice on the phone itself wins over one that speaks over the network: in the
 * mountains a network voice falls silent exactly when guidance matters. Among those, a natural one, then a known good one,
 * then the system's default. Null when the phone has no voice for the language (the browser then picks).
 */
export function pickVoice<V extends VoiceInfo>(voices: readonly V[], locale: string): V | null {
  const lang = locale === "ja" ? "ja" : "en";
  const good = lang === "ja" ? GOOD_JA : GOOD_EN;
  const score = (v: V) => (v.localService ? 8 : 0) + (NATURAL.test(v.name) ? 4 : 0) + (good.test(v.name) ? 2 : 0) + (v.default ? 1 : 0);
  const mine = voices.filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith(lang));
  return mine.reduce<V | null>((best, v) => (best === null || score(v) > score(best) ? v : best), null);
}
