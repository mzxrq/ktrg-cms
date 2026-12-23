// "Back" inside the site: to the page the visitor was on before, and never off the site.

/** The kind of page a path is, for "back to …"; null for one with no short name. */
export function pageKind(path: string) {
  const [first, id, more] = path.split("/").filter(Boolean);
  if (!first) return "home";
  if (first === "map") return "map";
  if (first === "routes") return more === "access" ? "access" : id ? "course" : "courses";
  if (first === "spots" && id) return "spot";
  if (first === "places") return id ? "place" : "places";
  if (first === "rallies") return id ? "rally" : "rallies";
  if (first === "blog") return id ? "post" : "blog";
  if (first === "bookmarks") return "bookmarks";
  if (first === "profile") return "profile";
  return null;
}
export type PageKind = NonNullable<ReturnType<typeof pageKind>>;

/** How many entries back the last different page is; 0 when there is none. Entries for the same page (a jump to a heading, a filter) are passed over, or the button would seem dead. */
export function stepsBack(urls: readonly (string | null)[], index: number): number {
  const page = (i: number) => (urls[i] ? new URL(urls[i]).pathname : null);
  for (let i = index - 1; i >= 0; i--) if (page(i) !== null && page(i) !== page(index)) return index - i;
  return 0;
}

interface Entry {
  url: string | null;
  index: number;
}
interface HistoryList extends EventTarget {
  entries(): Entry[];
  currentEntry: Entry | null;
}
/** The browser's list of this tab's entries, this site's only. */
const list = () => (window as { navigation?: HistoryList }).navigation;

// shortcut: a browser without that list (Safari before 26.2) only knows that the visit has moved, so going back past its first page can still leave the site; drop this when those are gone.
let moved = false;
const listeners = new Set<() => void>();
export function markMoved() {
  moved = true;
  listeners.forEach((l) => l());
}

const steps = () => {
  const nav = list();
  if (!nav) return moved ? 1 : 0;
  return nav.currentEntry ? stepsBack(nav.entries().map((e) => e.url), nav.currentEntry.index) : 0;
};

/** The path "back" goes to; "" when there is one but the browser does not tell which; null when there is none. */
export function backPath(): string | null {
  const n = steps();
  if (n === 0) return null;
  const nav = list();
  const url = nav?.currentEntry ? nav.entries()[nav.currentEntry.index - n]?.url : null;
  return url ? new URL(url).pathname : "";
}

export function watchBack(onChange: () => void) {
  const nav = list();
  listeners.add(onChange);
  nav?.addEventListener("currententrychange", onChange);
  return () => {
    listeners.delete(onChange);
    nav?.removeEventListener("currententrychange", onChange);
  };
}

/** Goes to the previous page of the site; false when there is none. */
export function goBack(): boolean {
  const n = steps();
  if (n > 0) window.history.go(-n);
  return n > 0;
}
