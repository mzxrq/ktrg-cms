import { isFiltering, MAX_SCAN, rowMatches, SCAN_BATCH, type ListFilter } from "./list-filter";
import { bad, ok, type Cursor, type FieldUi, type ListHook, type ListReadStore, type ListRow, type ListRules, type ListStore, type Result } from "./list-types";

export const PAGE_SIZE = 50;

/** A page cursor as text: the last row's createdAt (ISO) and id, joined by "_". */
export const CURSOR_PATTERN = "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z_[0-9a-fA-F-]{36}$";

export function cursorText(row: Pick<ListRow, "createdAt" | "id">): string {
  return `${row.createdAt.toISOString()}_${row.id}`;
}

/** null for no cursor or one that does not read as a time and an id (the route schema has already checked its shape). */
export function parseCursor(text: string | undefined): Cursor | null {
  if (!text) return null;
  const [time, id] = text.split("_");
  const createdAt = new Date(time ?? "");
  return Number.isNaN(createdAt.getTime()) || !id ? null : { createdAt, id };
}

export type ListReader<R extends ListRow> = ReturnType<typeof createListReader<R>>;
export type ListService<R extends ListRow, F> = ReturnType<typeof createListService<R, F>>;

/** Reading any list: pages of 50, newest first, and one row. */
export function createListReader<R extends ListRow>(deps: { store: ListReadStore<R>; pageSize?: number }) {
  const { store } = deps;
  const size = deps.pageSize ?? PAGE_SIZE;
  return {
    /** One page, and the cursor of the next one (null on the last page). */
    async list(cursor?: string, narrow?: { filter: ListFilter | undefined; fields: readonly FieldUi[] }): Promise<{ items: R[]; next: string | null }> {
      if (narrow && isFiltering(narrow.filter)) {
        const { filter, fields } = narrow;
        const kept: R[] = [];
        let at = parseCursor(cursor);
        let scanned = 0;
        let last: R | null = null;
        let more = true;
        while (more && kept.length <= size && scanned < MAX_SCAN) {
          const rows = await store.list(at, SCAN_BATCH);
          more = rows.length === SCAN_BATCH;
          scanned += rows.length;
          last = rows[rows.length - 1] ?? last;
          if (last) at = { createdAt: last.createdAt, id: last.id };
          kept.push(...rows.filter((r) => rowMatches(r as unknown as Record<string, unknown>, fields, filter)));
        }
        const items = kept.slice(0, size);
        // More to read when this page is full, or when the scan stopped early.
        const next = kept.length > size ? cursorText(items[items.length - 1]!) : more && last ? cursorText(last) : null;
        return { items, next };
      }
      const rows = await store.list(parseCursor(cursor), size + 1);
      const items = rows.slice(0, size);
      return { items, next: rows.length > size ? cursorText(items[items.length - 1]!) : null };
    },
    /**
     * Page number `n` (1 is the newest), with how many pages and rows there are. The rows are read from the start in
     * batches, one query at a time, and counted as they are kept; a page past the end is the last one.
     * shortcut: reads up to MAX_SCAN rows per request, so a table past that shows only its first MAX_SCAN rows (`capped`);
     * give the stores a count query and an offset if one grows that big.
     */
    async page(n: number, narrow?: { filter: ListFilter | undefined; fields: readonly FieldUi[] }): Promise<{ items: R[]; page: number; pages: number; total: number; capped: boolean }> {
      const filter = narrow && isFiltering(narrow.filter) ? narrow : null;
      const kept: R[] = [];
      let at: Cursor | null = null;
      let scanned = 0;
      let more = true;
      while (more && scanned < MAX_SCAN) {
        const rows: R[] = await store.list(at, SCAN_BATCH);
        more = rows.length === SCAN_BATCH;
        scanned += rows.length;
        const last = rows[rows.length - 1];
        if (last) at = { createdAt: last.createdAt, id: last.id };
        kept.push(...(filter ? rows.filter((r) => rowMatches(r as unknown as Record<string, unknown>, filter.fields, filter.filter!)) : rows));
      }
      const pages = Math.max(1, Math.ceil(kept.length / size));
      const page = Math.min(Math.max(1, Math.floor(n)), pages);
      return { items: kept.slice((page - 1) * size, page * size), page, pages, total: kept.length, capped: more };
    },
    get: (id: string) => store.get(id),
  };
}

/** A list an admin can also write: the table's rules before each write; conflicts reported. */
export function createListService<R extends ListRow, F>(deps: { store: ListStore<R, F>; rules: ListRules<F>; pageSize?: number; afterWrite?: ListHook<R>; log?: (message: string) => void; relations?: Record<string, (id: string) => Promise<boolean>> }) {
  const { store, rules } = deps;
  const log = deps.log ?? console.error;
  /**
   * True when a relation field (see `relations`: field name -> "does this row exist?") holds an id that points nowhere. Only
   * the values being saved are looked at, so an old dangling id never blocks editing the other fields.
   */
  const danglingRelation = async (values: Record<string, unknown>): Promise<boolean> => {
    for (const [field, exists] of Object.entries(deps.relations ?? {})) {
      const value = values[field];
      for (const id of Array.isArray(value) ? value : [value]) if (typeof id === "string" && id !== "" && !(await exists(id))) return true;
    }
    return false;
  };
  /** Run the hook after a saved change; a failure is logged (its message only) and the save stands. */
  const after = async (event: Parameters<ListHook<R>>[0]) => {
    try {
      await deps.afterWrite?.(event);
    } catch (err) {
      log(`list hook after ${event.type} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };
  const done = (r: R | "conflict" | null): Result<R> => (r === null ? bad("not_found") : r === "conflict" ? bad("conflict") : ok(r));

  return {
    ...createListReader(deps),

    async create(actor: string, input: F, opts: { id?: string } = {}): Promise<Result<R>> {
      const checked = await rules(input, "create");
      if (!checked.ok) return checked;
      if (await danglingRelation(checked.value as Record<string, unknown>)) return bad("validation_failed");
      const row = await store.create(actor, checked.value as F, opts.id);
      await after({ type: "create", actor, id: row.id, row });
      return ok(row);
    },

    async update(actor: string, id: string, expected: Date | string, input: Partial<F>): Promise<Result<R>> {
      // The rules see the whole row as it would be (a rule can compare two fields, only one of which changed);
      // only the changed fields are saved.
      const current = await store.get(id);
      if (!current) return bad("not_found");
      const checked = await rules({ ...current, ...input } as Partial<F>, "update");
      if (!checked.ok) return checked;
      const cleaned = checked.value as Record<string, unknown>;
      const changes = Object.fromEntries(Object.keys(input).map((k) => [k, cleaned[k]])) as Partial<F>;
      if (await danglingRelation(changes as Record<string, unknown>)) return bad("validation_failed");
      const saved = await store.update(actor, id, expected instanceof Date ? expected : new Date(expected), changes);
      if (saved !== null && saved !== "conflict") await after({ type: "update", actor, id, row: saved });
      return done(saved);
    },

    async remove(actor: string, id: string): Promise<Result<true>> {
      if (!(await store.remove(actor, id))) return bad("not_found");
      await after({ type: "delete", actor, id, row: null });
      return ok(true);
    },
  };
}
