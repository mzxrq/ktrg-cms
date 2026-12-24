import type { PublicRally } from "./api-content-types";
import { groupSlots } from "./api-content";
import { TOTAL_MOUNDS } from "./rally";

// The visitor's stamp book (/rallies): which of the 28 mounds they hold, and their stamps, newest first. Pure.

/** The chapters of the Lotus Sutra, one to a mound (葛城二十八宿): public facts, so a mound the CMS has not published yet has its name too. */
export const CHAPTERS = [
  "序品", "方便品", "譬喩品", "信解品", "薬草喩品", "授記品", "化城喩品",
  "五百弟子受記品", "授学無学人記品", "法師品", "見宝塔品", "堤婆達多品", "勧持品", "安楽行品",
  "従地湧出品", "如来寿量品", "分別功徳品", "随喜功徳品", "法師功徳品", "常不軽菩薩品", "如来神力品",
  "嘱累品", "薬王菩薩本事品", "妙音菩薩品", "観世音菩薩普門品", "陀羅尼品", "妙荘厳王本事品", "普賢菩薩勧発品",
] as const;

export interface Mound {
  number: number;
  chapter: string;
  state: "held" | "open" | "closed" | "soon";
  /** The place to open; null while none is published. */
  id: string | null;
}

/** The rally of the sutra mounds: the one of places where a place named after a chapter stands at that chapter's number. */
export const moundRallyOf = (rallies: readonly PublicRally[]): PublicRally | undefined =>
  rallies.find((r) => r.kind === "places" && r.places.some((p) => p.slot && CHAPTERS[p.slot - 1] && p.nameJa.includes(CHAPTERS[p.slot - 1]!)));

/** All 28 mounds in order. One with two places is held when both are, as the rally counts it. */
export function boundMounds(rally: PublicRally, held: ReadonlySet<string>, closed: ReadonlySet<string>): Mound[] {
  const groups = new Map(groupSlots(rally.places).map((g) => [g[0]!.slot, g]));
  return Array.from({ length: TOTAL_MOUNDS }, (_, i) => {
    const mound = { number: i + 1, chapter: CHAPTERS[i]! };
    const places = groups.get(i + 1);
    if (!places) return { ...mound, state: "soon", id: null };
    const left = places.filter((p) => !held.has(p.id));
    if (left.length === 0) return { ...mound, state: "held", id: places[0]!.id };
    const open = left.find((p) => !closed.has(p.id));
    return { ...mound, state: open ? "open" : "closed", id: (open ?? left[0]!).id };
  });
}

/** The places stamped, newest first. One press can stamp a mound and the place it is worshipped from: the mound leads. */
export function newestFirst<T extends { id: string }>(places: readonly T[], at: ReadonlyMap<string, string>, mounds: ReadonlySet<string>): { place: T; at: string }[] {
  return [...new Map(places.map((p) => [p.id, p])).values()]
    .flatMap((place) => (at.has(place.id) ? [{ place, at: at.get(place.id)! }] : []))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || Number(mounds.has(b.place.id)) - Number(mounds.has(a.place.id)));
}

const DIGITS = "〇一二三四五六七八九";
/** 1 to 99 in kanji, as a stamp book writes it: 二十三. */
export const kanjiNumber = (n: number): string => `${n >= 20 ? DIGITS[Math.floor(n / 10)] : ""}${n >= 10 ? "十" : ""}${n % 10 ? DIGITS[n % 10] : ""}`;

/** 十二月二十日, in Japan's time wherever the server is. */
export function kanjiDate(iso: string): string {
  const [month, day] = new Intl.DateTimeFormat("en-US", { month: "numeric", day: "numeric", timeZone: "Asia/Tokyo" }).format(new Date(iso)).split("/").map(Number);
  return `${kanjiNumber(month!)}月${kanjiNumber(day!)}日`;
}

/** The place in the brackets at a mound's end, without its chapter: 葛城第1経塚 （友ヶ島・序品） is at 友ヶ島. */
export const whereOf = (name: string, chapter: string): string => (/[（(]([^（(]*)[)）]\s*$/.exec(name)?.[1] ?? "").split("・").filter((x) => x !== chapter).join("・");

/** A place's name without the note in brackets at its end: 九品寺(御所市) is 九品寺 on a page of the book. */
export const nameOnly = (name: string): string => name.replace(/[\s　]*[（(][^（(]*[)）]\s*$/, "") || name;
