type Store = Pick<Storage, "getItem" | "setItem">;

/**
 * Whether this is the browser's first visit to the site or a later one, and whether this is the first page of the visit.
 * localStorage holds only "has been here"; sessionStorage keeps the answer for the rest of the tab's visit. No id.
 * The stores come as functions because even reading `window.localStorage` can throw.
 */
export function visitKind(local: () => Store, session: () => Store): { visitor?: "new" | "repeat"; entry?: boolean } {
  try {
    const known = session().getItem("ktrg.visit");
    if (known === "new" || known === "repeat") return { visitor: known, entry: false };
    const visitor = local().getItem("ktrg.visited") ? "repeat" : "new";
    local().setItem("ktrg.visited", "1");
    session().setItem("ktrg.visit", visitor);
    return { visitor, entry: true };
  } catch {
    return {};
  }
}
