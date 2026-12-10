import { SQL } from "bun";
import { connectionFor } from "../src/db/client";
import { CONTENT_TABLES, LINK_PARENT, PUSH_SKIP, hasLocalAddress, quoteIdent as q, upsertSql } from "./ktrg-lib";

// `ktrg local pull` / `push`: copy the content tables between production and the local database (see CONTENT_TABLES).
// The production address is typed at a plain prompt (shown as typed, user 2026-12-10) and only lives in this process.

type Db = InstanceType<typeof SQL>;
type Row = Record<string, unknown>;

/** Connect to production: query options Vercel or Supabase add (pgbouncer=true) dropped, TLS unless it is this computer. */
export function openProduction(raw: string): Db | string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "That is not a postgres:// address. Nothing was read or sent.";
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") return "That is not a postgres:// address. Nothing was read or sent.";
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  // The app's own clean-up (drops supa= / pgbouncer=); sslmode goes too, since tls below says it.
  const clean = new URL(connectionFor(url.toString()).url);
  clean.searchParams.delete("sslmode");
  // Encrypted but the certificate not checked, as sslmode=require and the live site (Supabase signs its pooler's certificate
  // with its own authority). No prepared statements: a pooler may not keep them between queries.
  return new SQL(clean.toString(), { prepare: false, tls: local ? false : { rejectUnauthorized: false }, max: 1 });
}

const latestMigration = async (db: Db) => Number((await db`select coalesce(max(created_at), 0)::bigint as n from drizzle.__drizzle_migrations`)[0].n);

async function columns(db: Db, table: string): Promise<{ cols: string[]; pk: string[]; userCols: Set<string> }> {
  const cols = (await db`select column_name as c from information_schema.columns where table_schema = 'public' and table_name = ${table} order by ordinal_position`).map((r: Row) => String(r.c));
  const pk = (await db`select a.attname as c from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = ${`public.${table}`}::regclass and i.indisprimary`).map((r: Row) => String(r.c));
  const userCols = (
    await db`select kcu.column_name as c from information_schema.table_constraints tc
      join information_schema.key_column_usage kcu using (constraint_schema, constraint_name)
      join information_schema.constraint_column_usage ccu using (constraint_schema, constraint_name)
      where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public' and tc.table_name = ${table} and ccu.table_name = 'users'`
  ).map((r: Row) => String(r.c));
  return { cols, pk, userCols: new Set(userCols) };
}

/** The columns both sides have, without any that points at a user account. */
async function shared(from: Db, to: Db, table: string) {
  const [a, b] = [await columns(from, table), await columns(to, table)];
  const there = new Set(b.cols);
  return { cols: a.cols.filter((c) => there.has(c) && !a.userCols.has(c) && !b.userCols.has(c)), pk: b.pk };
}

const rowsOf = async (db: Db, table: string): Promise<string> =>
  String((await db.unsafe(`select coalesce(json_agg(t), '[]'::json)::text as j from public.${q(table)} t`))[0].j);

/** The content of a database as one value: its migration level and, per table, its columns and rows. */
export type Snapshot = { migration: number; tables: Record<string, { cols: string[]; rows: Row[] }> };

/** Read the content tables. Columns that point at a user account are left out here, so they never leave the database. */
export async function exportContent(db: Db): Promise<Snapshot> {
  const tables: Snapshot["tables"] = {};
  for (const table of CONTENT_TABLES) {
    const { cols, userCols } = await columns(db, table);
    const keep = cols.filter((c) => !userCols.has(c));
    const rows = (JSON.parse(await rowsOf(db, table)) as Row[]).map((r) => Object.fromEntries(keep.map((c) => [c, r[c]])));
    tables[table] = { cols: keep, rows };
  }
  return { migration: await latestMigration(db), tables };
}

/** A snapshot replaces the local content (local stamps and the like that pointed at it go too). */
export async function importContent(local: Db, snap: Snapshot): Promise<number> {
  if (snap.migration > (await latestMigration(local))) return console.error("Production has a migration this branch does not: update the branch from main, then pull again."), 1;
  const copied: string[] = [];
  await local.begin(async (tx) => {
    // Rows go in parent first anyway; replica skips the reference checks for the one table that points at itself (spots).
    await tx`set local session_replication_role = replica`;
    await tx.unsafe(`truncate ${CONTENT_TABLES.map((t) => `public.${q(t)}`).join(", ")} cascade`);
    for (const table of CONTENT_TABLES) {
      const part = snap.tables[table];
      if (!part) continue;
      const here = await columns(tx as unknown as Db, table);
      const cols = part.cols.filter((c) => here.cols.includes(c) && !here.userCols.has(c));
      const list = cols.map(q).join(", ");
      await tx.unsafe(`insert into public.${q(table)} (${list}) select ${list} from json_populate_recordset(null::public.${q(table)}, $1::text::json)`, [JSON.stringify(part.rows)]);
      copied.push(`${table} ${part.rows.length}`);
    }
  });
  console.log(`Copied from production: ${copied.join(", ")}.`);
  return 0;
}

export const pullContent = async (prod: Db, local: Db) => importContent(local, await exportContent(prod));

type Plan = { table: string; json: string; cols: string[]; pk: string[]; added: number; changed: number; removed: number };

/** What a push would do to each table: rows new to production, rows that differ, links that would go. Changes nothing. */
async function planPush(local: Db, prod: Db): Promise<Plan[]> {
  const plans: Plan[] = [];
  for (const table of CONTENT_TABLES.filter((t) => !PUSH_SKIP.has(t))) {
    const { cols, pk } = await shared(local, prod, table);
    const json = await rowsOf(local, table);
    const t = `public.${q(table)}`;
    const l = `(select ${cols.map(q).join(", ")} from json_populate_recordset(null::${t}, $1::text::json))`;
    const on = pk.map((c) => `p.${q(c)} = l.${q(c)}`).join(" and ");
    const rest = cols.filter((c) => !pk.includes(c));
    const differs = rest.length ? `(${rest.map((c) => `l.${q(c)}`).join(", ")}) is distinct from (${rest.map((c) => `p.${q(c)}`).join(", ")})` : "false";
    const [d] = await prod.unsafe(
      `select count(*) filter (where p.${q(pk[0]!)} is null)::int as added, count(*) filter (where p.${q(pk[0]!)} is not null and ${differs})::int as changed from ${l} l left join ${t} p on ${on}`,
      [json],
    );
    const parent = LINK_PARENT[table];
    const removed = parent
      ? Number((await prod.unsafe(`select count(*)::int as n from ${t} p where p.${q(parent)} in (select ${q(parent)} from ${l} x) and not exists (select 1 from ${l} l where ${on})`, [json]))[0].n)
      : 0;
    plans.push({ table, json, cols, pk, added: d.added, changed: d.changed, removed });
  }
  return plans;
}

/** The local content goes to production: new rows added, changed rows updated, nothing else deleted. One transaction. */
export async function pushContent(local: Db, prod: Db, confirm: (question: string) => boolean): Promise<number> {
  const [l, p] = [await latestMigration(local), await latestMigration(prod)];
  if (l !== p) return console.error(l > p ? "This branch has a migration production does not have yet: merge it first (production migrates on merge), then push." : "Production has a migration this branch does not: update the branch from main, then push."), 1;
  const plans = await planPush(local, prod);
  const leaking = plans.filter((x) => hasLocalAddress(x.json)).map((x) => x.table);
  if (leaking.length) return console.error(`Not sent: ${leaking.join(", ")} mention localhost (a photo or link only this computer can open). Fix it in the local admin first.`), 1;
  const busy = plans.filter((x) => x.added || x.changed || x.removed);
  if (!busy.length) return console.log("Production already has all of this. Nothing to send."), 0;
  console.log("\nWhat production would get:");
  for (const x of busy) console.log(`  ${x.table.padEnd(26)} ${x.added} new, ${x.changed} changed${x.removed ? `, ${x.removed} links removed` : ""}`);
  console.log("\nChanged rows replace what is on production now, including edits made there since your last pull.");
  if (!confirm("Send this to production? Type yes: ")) return console.log("Stopped. Nothing was sent."), 1;
  await prod.begin(async (tx) => {
    for (const x of busy) {
      const parent = LINK_PARENT[x.table];
      if (parent) {
        const l = `(select ${x.cols.map(q).join(", ")} from json_populate_recordset(null::public.${q(x.table)}, $1::text::json))`;
        const on = x.pk.map((c) => `p.${q(c)} = l.${q(c)}`).join(" and ");
        await tx.unsafe(`delete from public.${q(x.table)} p where p.${q(parent)} in (select ${q(parent)} from ${l} x) and not exists (select 1 from ${l} l where ${on})`, [x.json]);
      }
      await tx.unsafe(upsertSql(x.table, x.cols, x.pk), [x.json]);
    }
  });
  console.log("Sent. Open a course page on the live site to check.");
  return 0;
}
