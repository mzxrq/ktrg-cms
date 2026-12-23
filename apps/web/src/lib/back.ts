// "Back" inside the site: to the page the visitor was on before, and never off the site.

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

export const canGoBack = () => steps() > 0;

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
