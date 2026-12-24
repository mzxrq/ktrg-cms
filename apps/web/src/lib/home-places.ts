import type { RouteDetail, SpotListItem } from "./content";
import { plainRich } from "./rich-text";

// What draws a visitor in: a few places along the open courses or still ahead, and one sentence on each. Pure; tests in home-places.test.ts.

// shortcut: the best photos picked by hand (2026-12-23), first one largest; give editors a box for it when they want to change them.
const PICKED: readonly string[] = [
  "ea5608be-0edf-4167-a1ac-cbd5cd12c60f", // 第3砲台跡
  "ffc01d3a-cf4c-4508-b574-e117d7280b89", // 野奈浦桟橋
  "09d39c6f-ddaf-4a8d-8684-bd8b445bc7b3", // 加太淡嶋神社
  "363ab1fb-4d25-4e4f-b696-ea8c6f03b19a", // 葛木水分神社
  "2eed8c09-40ab-4b5a-b2da-4eeb211f65ad", // 葛城一言主神社
];
const TILES = 5;

/** Open places with a photo: the picked ones first, then temples, viewpoints and mounds. */
function bestPlaces(spots: readonly SpotListItem[]): SpotListItem[] {
  const all = spots.filter((s) => s.photoUrl && s.status === "open");
  const picked = PICKED.flatMap((id) => all.find((s) => s.id === id) ?? []);
  const others = all.filter((s) => !picked.includes(s) && (s.kind === "temple" || s.kind === "view" || s.kind === "mound"));
  return [...picked, ...others];
}

/** The collage has a layout for five photos and for three; with fewer there is none, so it never has holes. */
const fullSet = (spots: SpotListItem[]) => spots.slice(0, spots.length >= TILES ? TILES : spots.length >= 3 ? 3 : 0);

/** Five places along the open courses, else none. */
export function placesToShow(routes: readonly RouteDetail[]): SpotListItem[] {
  const shown = bestPlaces(routes.flatMap((r) => r.spots)).slice(0, TILES);
  return shown.length === TILES ? shown : [];
}

/** What there is to see on one course (見どころ): five places, else three, else none. */
export const highlightsOf = (route: Pick<RouteDetail, "spots">) => fullSet(bestPlaces(route.spots));

/** The places of one course still to visit, in order, without `next` (it has the large photo): five, else three, else none. */
export function placesAhead(slots: readonly { spot: SpotListItem }[], next: string | undefined): SpotListItem[] {
  return fullSet(slots.map((s) => s.spot).filter((s) => s.photoUrl && s.status === "open" && !s.stamped && s.id !== next && s.kind !== "station" && s.kind !== "bus_stop"));
}

/** The first sentence of a text in the visitor's language; null when it has none in it. */
export function firstSentence(ja: string | null | undefined, en: string | null | undefined, locale: string): string | null {
  const text = plainRich((locale === "ja" ? ja : en) ?? "").trim();
  return (locale === "ja" ? /^[^。\n]+。/ : /^.+?(?:[a-z0-9]{3}|\))\.(?=\s|$)/).exec(text)?.[0] ?? null;
}

/** Why to walk a course: the first sentence of its history. */
export const courseHook = (route: Pick<RouteDetail, "historyJa" | "historyEn">, locale: string) => firstSentence(route.historyJa, route.historyEn, locale);
