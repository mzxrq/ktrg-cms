import type { HomeLayout, HomeSection } from "@ktrg/api"; // types only: nothing from the API is bundled

// The order of the home page's sections (管理 > ページ > ホーム). The API validates and stores it (site-settings/home-layout.ts, whose
// section ids this file repeats); here: today's order, which list a visitor gets, and the list edits the admin makes.

export type { HomeLayout, HomeSection };
export type Audience = "first" | "member";
export const AUDIENCES: readonly Audience[] = ["first", "member"];

/** Today's order of the page's own sections, by audience: what the page shows until an admin saves a layout. */
export const BUILTIN_ORDER: Record<Audience, readonly string[]> = {
  first: ["courses", "notices", "journey", "film", "official", "tourism", "before", "start", "blog"],
  member: ["walk", "story", "courses", "film", "official", "tourism", "before"],
};
/** Left out of the page until an admin shows them: a returning visitor's page keeps to the walk (2026-12-23, user). */
const HIDDEN_AT_FIRST: Record<Audience, readonly string[]> = { first: [], member: ["film", "official"] };
/** Never hidden or left out (the server refuses it too). */
export const LOCKED: Record<Audience, readonly string[]> = { first: ["notices", "before"], member: ["walk", "before"] };

export const MAX_SECTIONS = 30;
export const MAX_POSTS = 12;

type Builtin = Extract<HomeSection, { kind: "builtin" }>;
const builtin = (id: string, hidden = false) => ({ kind: "builtin", id, hidden }) as Builtin;

/** Today's page, as a list. */
export const defaultSections = (audience: Audience): HomeSection[] => BUILTIN_ORDER[audience].map((id) => builtin(id, HIDDEN_AT_FIRST[audience].includes(id)));

/**
 * The saved list for this audience and language, else Japanese's order of the page's own sections, else null. Sections an admin
 * added hold text in one language, so a language with no list of its own never borrows them (nobody has to remember to save English).
 */
function savedList(layout: HomeLayout | null, audience: Audience, locale: string): HomeSection[] | null {
  const lists = layout?.[audience] as Record<string, HomeSection[] | undefined> | undefined;
  return lists?.[locale] ?? lists?.ja?.filter((s) => s.kind === "builtin") ?? null;
}

/** What a visitor's page shows, in order: the saved list (hidden ones left out), or today's page when nothing is saved. */
export function sectionsFor(layout: HomeLayout | null, audience: Audience, locale: string): HomeSection[] {
  const list = savedList(layout, audience, locale);
  return (list ?? defaultSections(audience)).filter((s) => !s.hidden);
}

/**
 * The list the editor works on for one language: its own saved list, else a copy of what its visitors get now (Japanese's, else
 * today's page). A page's own section the saved list lacks (added to the page since) is put at the end, hidden; a locked one visible.
 */
export function editableList(layout: HomeLayout | null, audience: Audience, lang: string): HomeSection[] {
  const list = [...(savedList(layout, audience, lang) ?? defaultSections(audience))];
  for (const id of BUILTIN_ORDER[audience]) if (!list.some((s) => s.kind === "builtin" && s.id === id)) list.push(builtin(id, !LOCKED[audience].includes(id)));
  return list.map((s) => (s.kind === "builtin" && LOCKED[audience].includes(s.id) ? { ...s, hidden: false } : s));
}

/** The layout with one audience's and language's list replaced. */
export function withList(layout: HomeLayout | null, audience: Audience, lang: string, list: HomeSection[]): HomeLayout {
  const now = layout ?? {};
  return { ...now, [audience]: { ...(now[audience] ?? {}), [lang]: list } };
}

/** The list with the section at `from` moved to `to` (out of range: unchanged). */
export function move<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  next.splice(to, 0, next.splice(from, 1)[0]!);
  return next;
}

/** An id for an added block that is not in the list yet. */
export function newBlockId(list: readonly HomeSection[]): string {
  const taken = new Set(list.map((s) => s.id));
  for (let n = list.length + 1; ; n++) if (!taken.has(`block-${n}`)) return `block-${n}`;
}

/** What the public settings answered, as a layout; null when it is not one (the page then shows today's order). */
export function parseHomeLayout(raw: unknown): HomeLayout | null {
  if (typeof raw !== "object" || raw === null) return null;
  const out: Record<string, Record<string, HomeSection[]>> = {};
  for (const audience of AUDIENCES) {
    const lists = (raw as Record<string, unknown>)[audience];
    if (typeof lists !== "object" || lists === null) continue;
    for (const [lang, list] of Object.entries(lists)) {
      if (!Array.isArray(list)) continue;
      const ok = list.filter((s): s is HomeSection => typeof s === "object" && s !== null && typeof (s as { id?: unknown }).id === "string" && typeof (s as { kind?: unknown }).kind === "string");
      (out[audience] ??= {})[lang] = ok;
    }
  }
  return out as HomeLayout;
}

/** The chosen items that are on the public lists, in the chosen order: a draft or a deleted post is simply not there. */
export function chosenItems<T extends { id: string }>(ids: readonly string[], published: readonly T[]): T[] {
  const byId = new Map(published.map((p) => [p.id, p]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}
