import type { TObject, TOptional, TProperties } from "@sinclair/typebox";
import { Elysia, t } from "elysia";
import { fail } from "../auth/http";
import { can, type Permission } from "../auth/permissions";
import { routeKit, type KitServices, type RouteOptions } from "../auth/route-kit";
import type { ErrorCode } from "../lib/api-errors";
import { Value } from "@sinclair/typebox/value";
import type { SnapshotReason, SnapshotRow, SnapshotStore } from "../snapshots/snapshot-store";
import { eqFromQuery } from "./list-filter";
import { CURSOR_PATTERN, type ListReader, type ListService } from "./list-service";
import type { ListMeta, ListRow, ListUi } from "./list-types";

/**
 * One admin list, described once: where it lives (`/admin/lists/<key>`), who may use it, the fields an admin may
 * write (TypeBox, so bodies are validated before anything runs), which service holds it, what an admin may do with
 * it, and how its screens look (`ui`: the web app draws the menu, list and form from this alone).
 */
export interface ReadDef<K extends string, R extends ListRow, S> {
  key: K;
  permission: Permission;
  service: (services: S) => ListReader<R>;
  ops: ListMeta["ops"];
  ui: ListUi;
}

/** A list an admin can also write (create / change / delete through listWriteRoutes). */
export interface ListDef<K extends string, P extends TProperties, R extends ListRow, S> extends ReadDef<K, R, S> {
  fields: P;
  service: (services: S) => ListService<R, Fields<P>>;
}

// shortcut: inside these generic factories TypeScript cannot resolve a TypeBox body type, so bodies are cast to the
// fields at this one boundary. The schemas still validate every request, and the typed client (Eden) sees the
// concrete types wherever a list is mounted.
type Fields<P extends TProperties> = TObject<P>["static"];

/** Times as ISO text, so the editor can send `updatedAt` back exactly as it got it. */
export const rowOut = <R extends ListRow>(r: R) => ({ ...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() });

function statusOf(reason: ErrorCode): 400 | 404 | 409 | 422 {
  switch (reason) {
    case "not_found":
      return 404;
    case "validation_failed":
      return 422;
    case "conflict":
      return 409;
    default:
      return 400; // a field the table's rules refused
  }
}

const idParams = t.Object({ id: t.String({ format: "uuid" }) });

/** Read a list: a page (newest first, `?cursor=` for the next one; `?q=` and `?filter=field:value` narrow it) and one row. */
export function listReadRoutes<K extends string, R extends ListRow, S extends KitServices>(
  def: ReadDef<K, R, S>,
  getServices: () => S,
  opts: RouteOptions,
) {
  const { plugins } = routeKit(getServices, opts);
  const svc = () => def.service(getServices());
  return new Elysia({ prefix: `/admin/lists/${def.key}` as `/admin/lists/${K}`, detail: { tags: ["Admin lists"] } })
    .use(plugins)
    .get(
      "/",
      async ({ query }) => {
        const narrow = { filter: { q: query.q?.trim(), eq: eqFromQuery(query.filter) }, fields: def.ui.fields };
        // `?page=3` gives numbered pages (with how many there are); `?cursor=` is the older "the page after this row".
        if (query.page !== undefined) {
          const p = await svc().page(query.page, narrow);
          return { ok: true as const, items: p.items.map(rowOut), next: null, page: p.page, pages: p.pages, total: p.total, capped: p.capped };
        }
        const page = await svc().list(query.cursor, narrow);
        return { ok: true as const, items: page.items.map(rowOut), next: page.next };
      },
      {
        auth: def.permission,
        query: t.Object({
          cursor: t.Optional(t.String({ pattern: CURSOR_PATTERN })),
          page: t.Optional(t.Numeric({ minimum: 1, maximum: 100_000 })),
          // Search words, and "field:value" filters (repeat the parameter for several).
          q: t.Optional(t.String({ maxLength: 100 })),
          filter: t.Optional(t.Union([t.String({ maxLength: 200 }), t.Array(t.String({ maxLength: 200 }), { maxItems: 10 })])),
        }),
      },
    )
    .get(
      "/:id",
      async ({ params, set }) => {
        const row = await svc().get(params.id);
        return row ? { ok: true as const, item: rowOut(row) } : fail(set, 404, "not_found");
      },
      { auth: def.permission, params: idParams },
    );
}

/**
 * Write a list: create (every field), change (the fields that change, plus the `updatedAt` the editor loaded; 409
 * `conflict` when someone saved first) and delete. Rate limited like every admin write; the store audits.
 */
export function listWriteRoutes<K extends string, P extends TProperties, R extends ListRow, S extends KitServices & { snapshots?: SnapshotStore }>(
  def: ListDef<K, P, R, S>,
  getServices: () => S,
  opts: RouteOptions,
) {
  const { plugins } = routeKit(getServices, opts);
  const svc = () => def.service(getServices());
  const fields = t.Object(def.fields);
  // Every field optional (only what changes is sent), plus the `updatedAt` the editor loaded.
  const optional = Object.fromEntries(Object.entries(def.fields).map(([k, v]) => [k, t.Optional(v)])) as { [Key in keyof P]: TOptional<P[Key]> };
  const changes = t.Object({ updatedAt: t.String({ format: "date-time" }), ...optional });
  // 履歴 and ゴミ箱 (ListUi.history): a copy of the row before each change, and of each deleted row.
  const snapshots = () => (def.ui.history ? getServices().snapshots : undefined);
  // A copy's fields an admin may write, each checked against this list's own schema (the service does not run TypeBox).
  const writable = (snapshot: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(def.fields).flatMap(([k, schema]) => (k in snapshot && Value.Check(schema, snapshot[k]) ? [[k, snapshot[k]]] : []))) as Partial<Fields<P>>;
  // shortcut: the copy is written after the change, outside its transaction: a failed copy loses one history step, never the change.
  const keep = async (actor: string, id: string, reason: SnapshotReason, row: R | null) => {
    if (row) await snapshots()?.record(def.key, id, reason, rowOut(row) as unknown as Record<string, unknown>, actor) // a row is plain JSON-able data;
  };
  const app = new Elysia({ prefix: `/admin/lists/${def.key}` as `/admin/lists/${K}`, detail: { tags: ["Admin lists"] } })
    .use(plugins)
    .post(
      "/",
      async ({ user, body, set }) => {
        const r = await svc().create(user.id, body as Fields<P>);
        if (!r.ok) return fail(set, statusOf(r.reason), r.reason);
        set.status = 201;
        return { ok: true as const, item: rowOut(r.value) };
      },
      { auth: def.permission, rateLimit: { adminWriteUser: "user.id" }, body: fields },
    )
    .patch(
      "/:id",
      async ({ user, params, body, set }) => {
        const { updatedAt, ...changes } = body as unknown as { updatedAt: string } & Record<string, unknown>;
        const before = snapshots() ? await svc().get(params.id) : null;
        const r = await svc().update(user.id, params.id, updatedAt, changes as Partial<Fields<P>>);
        if (r.ok) await keep(user.id, params.id, "edit", before);
        return r.ok ? { ok: true as const, item: rowOut(r.value) } : fail(set, statusOf(r.reason), r.reason);
      },
      {
        auth: def.permission,
        rateLimit: { adminWriteUser: "user.id" },
        params: idParams,
        body: changes,
      },
    )
    .delete(
      "/:id",
      async ({ user, params, set }) => {
        const before = snapshots() ? await svc().get(params.id) : null;
        const r = await svc().remove(user.id, params.id);
        if (r.ok) await keep(user.id, params.id, "delete", before);
        return r.ok ? { ok: true as const } : fail(set, statusOf(r.reason), r.reason);
      },
      { auth: def.permission, rateLimit: { adminWriteUser: "user.id" }, params: idParams },
    );
  if (!def.ui.history) return app;
  const shown = (s: SnapshotRow) => ({ id: s.id, itemId: s.itemId, actorName: s.actorName, createdAt: s.createdAt.toISOString(), item: s.snapshot });
  return app
    .get(
      "/trash",
      async () => ({ ok: true as const, items: (await getServices().snapshots!.trash(def.key)).map(shown) }),
      { auth: def.permission },
    )
    .post(
      "/trash/:sid/restore",
      async ({ user, params, set }) => {
        const s = await getServices().snapshots!.get(params.sid);
        if (!s || s.listKey !== def.key || s.reason !== "delete") return fail(set, 404, "not_found");
        // Made again under its own id (so links to it work again) through the list's own rules; the copy leaves the trash.
        if (await svc().get(s.itemId)) return fail(set, 409, "conflict");
        const r = await svc().create(user.id, writable(s.snapshot) as Fields<P>, { id: s.itemId });
        if (!r.ok) return fail(set, statusOf(r.reason), r.reason);
        await getServices().snapshots!.remove(s.id);
        set.status = 201;
        return { ok: true as const, item: rowOut(r.value) };
      },
      { auth: def.permission, rateLimit: { adminWriteUser: "user.id" }, params: t.Object({ sid: t.String({ format: "uuid" }) }) },
    )
    .get(
      "/:id/versions",
      async ({ params }) => ({ ok: true as const, items: (await getServices().snapshots!.versions(def.key, params.id)).map(shown) }),
      { auth: def.permission, params: idParams },
    )
    .post(
      "/:id/versions/:sid/restore",
      async ({ user, params, body, set }) => {
        const s = await getServices().snapshots!.get(params.sid);
        if (!s || s.listKey !== def.key || s.itemId !== params.id || s.reason !== "edit") return fail(set, 404, "not_found");
        // An ordinary change through the list's own rules (409 when someone saved since the editor loaded); undoable in turn.
        const before = await svc().get(params.id);
        const r = await svc().update(user.id, params.id, body.updatedAt, writable(s.snapshot));
        if (!r.ok) return fail(set, statusOf(r.reason), r.reason);
        await keep(user.id, params.id, "edit", before);
        return { ok: true as const, item: rowOut(r.value) };
      },
      {
        auth: def.permission,
        rateLimit: { adminWriteUser: "user.id" },
        params: t.Object({ id: t.String({ format: "uuid" }), sid: t.String({ format: "uuid" }) }),
        body: t.Object({ updatedAt: t.String({ format: "date-time" }) }),
      },
    );
}

/**
 * GET /admin/lists: how to draw every list this account may use (the web app's menu, list pages and forms). Any
 * logged-in account may ask; a participant gets an empty list. It holds labels and field kinds, never data.
 */
export function listMetaRoutes<S extends KitServices>(defs: readonly Pick<ReadDef<string, ListRow, S>, "key" | "permission" | "ops" | "ui">[], getServices: () => S, opts: RouteOptions) {
  const { plugins } = routeKit(getServices, opts);
  return new Elysia({ prefix: "/admin/lists", detail: { tags: ["Admin lists"] } })
    .use(plugins)
    .get(
      "/",
      ({ user }) => ({
        ok: true as const,
        lists: defs.filter((d) => can(user.role, d.permission)).map((d): ListMeta => ({ key: d.key, ops: d.ops, ...d.ui })),
      }),
      { auth: "me.manage" },
    );
}
