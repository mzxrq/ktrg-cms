import { t, type Static } from "elysia";
import { isPhotoUrl } from "../lib/https-url";
import { oneOf } from "../lib/schemas";

// The order of the home page's sections (管理 > ページ > ホーム), one JSON value in the site settings (`home_layout`).
// Per audience (a first visit, or signed in) and per language: an ordered list of sections, each with a hidden flag. A section
// is one of the page's own (its id is fixed here and in the web app's lib/home-layout.ts), or one an admin added (words, a photo
// with a link, chosen posts). A language with no list of its own shows Japanese's; no saved value at all shows today's order.

export const HOME_AUDIENCES = ["first", "member"] as const;
export type HomeAudience = (typeof HOME_AUDIENCES)[number];
export const HOME_LANGS = ["ja", "en", "de", "fr", "th", "es"] as const;

/** The page's own sections, by audience. The signed-in page's `walk` holds the notices beside the walker's progress. */
export const BUILTIN_SECTIONS = {
  first: ["journey", "notices", "courses", "film", "start", "blog", "official", "tourism", "before"],
  member: ["walk", "courses", "story", "film", "official", "tourism", "before"],
} as const satisfies Record<HomeAudience, readonly string[]>;
const ALL_BUILTIN = ["journey", "notices", "courses", "film", "start", "blog", "official", "tourism", "before", "walk", "story"] as const;

/** Sections that must stay on the page: the trail notices (safety) and what to know before leaving. */
export const LOCKED_SECTIONS = { first: ["notices", "before"], member: ["walk", "before"] } as const satisfies Record<HomeAudience, readonly string[]>;

export const MAX_SECTIONS = 30;
const id = t.String({ pattern: "^[a-z0-9-]{1,40}$" });
const strict = { additionalProperties: false } as const;

export const HOME_SECTION = t.Union([
  t.Object({ kind: t.Literal("builtin"), id: oneOf(ALL_BUILTIN), hidden: t.Boolean() }, strict),
  t.Object({ kind: t.Literal("text"), id, hidden: t.Boolean(), heading: t.String({ maxLength: 100 }), body: t.String({ maxLength: 4000 }) }, strict),
  t.Object({ kind: t.Literal("photo"), id, hidden: t.Boolean(), photoUrl: t.String({ maxLength: 500 }), caption: t.String({ maxLength: 200 }), url: t.String({ maxLength: 500 }), buttonText: t.String({ maxLength: 40 }) }, strict),
  t.Object({ kind: t.Literal("posts"), id, hidden: t.Boolean(), postIds: t.Array(t.String({ format: "uuid" }), { maxItems: 12 }) }, strict),
]);
export type HomeSection = Static<typeof HOME_SECTION>;

const sections = t.Array(HOME_SECTION, { maxItems: MAX_SECTIONS });
const perLang = t.Object(
  {
    ja: t.Optional(sections),
    en: t.Optional(sections),
    de: t.Optional(sections),
    fr: t.Optional(sections),
    th: t.Optional(sections),
    es: t.Optional(sections),
  },
  strict,
);
export const HOME_LAYOUT = t.Object({ first: t.Optional(perLang), member: t.Optional(perLang) }, strict);
export type HomeLayout = Static<typeof HOME_LAYOUT>;

/** A web address or a path on this site: http(s) only, or a path starting with one "/" (never "//", which is another site). */
export function isHomeLink(v: string): boolean {
  if (v.length > 500) return false;
  if (v.startsWith("/")) return !v.startsWith("//") && !v.includes("\\");
  try {
    return ["http:", "https:"].includes(new URL(v).protocol);
  } catch {
    return false;
  }
}

export type LayoutProblem = "validation_failed" | "invalid_photo_url" | "home_section_locked";

/**
 * What the schema cannot say: one list per audience and language holds each id once, only that audience's own sections, the locked
 * ones shown, and every address safe. Returns the first problem, or null.
 */
export function checkHomeLayout(layout: HomeLayout, photoHosts: readonly string[] = []): LayoutProblem | null {
  for (const audience of HOME_AUDIENCES) {
    for (const list of Object.values(layout[audience] ?? {})) {
      const seen = new Set<string>();
      for (const s of list) {
        if (seen.has(s.id)) return "validation_failed";
        seen.add(s.id);
        if (s.kind === "builtin" && !(BUILTIN_SECTIONS[audience] as readonly string[]).includes(s.id)) return "validation_failed";
        if (s.kind === "photo") {
          if (s.photoUrl !== "" && !isPhotoUrl(s.photoUrl, photoHosts)) return "invalid_photo_url";
          if (s.url !== "" && !isHomeLink(s.url)) return "validation_failed";
        }
      }
      for (const locked of LOCKED_SECTIONS[audience]) {
        const s = list.find((x) => x.kind === "builtin" && x.id === locked);
        if (!s || s.hidden) return "home_section_locked";
      }
    }
  }
  return null;
}

/** What visitors read: hidden sections removed (they are the admin's business), the rest as saved. */
export function publicHomeLayout(layout: HomeLayout | null): HomeLayout | null {
  if (!layout) return null;
  const strip = (p: HomeLayout["first"]) => (p ? Object.fromEntries(Object.entries(p).map(([lang, list]) => [lang, list.filter((s) => !s.hidden)])) : undefined);
  return { first: strip(layout.first), member: strip(layout.member) } as HomeLayout;
}
