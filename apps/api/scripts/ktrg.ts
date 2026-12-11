import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { SQL } from "bun";
import { databaseUrlFrom } from "../src/parse-env";
import { dbErrorText, isMissingJournal } from "./db-url-check";
import { importContent, openProduction, pullContent, pushContent, type Snapshot } from "./content-sync";
import { HELP, makeSealKeys, newFiles, parseJournal, pendingMigrations, unseal } from "./ktrg-lib";

// The project's command line: `bun run ktrg <command>` from the repo root (see HELP in ktrg-lib.ts).

const root = resolve(import.meta.dir, "../../..");
const api = resolve(root, "apps/api");
const drizzleDir = resolve(api, "drizzle");

/** Run a command, showing its output; resolves with its exit code. */
async function run(cmd: string[], cwd = root, env: Record<string, string | undefined> = process.env): Promise<number> {
  const child = Bun.spawn(cmd, { cwd, env, stdin: "inherit", stdout: "inherit", stderr: "inherit" });
  return child.exited;
}

// `ktrg local`: a whole site on this computer for testing (no Vercel build), on its own throwaway database in Docker.
const LOCAL = { container: "ktrg-local-db", volume: "ktrg-local-data", dbPort: 5544, api: 3471, web: 3472 };

const quiet = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "ignore", stderr: "ignore" }).exitCode;

/** Start (or create) the local database and bring it up to the newest migration; the env to run anything against it, or an exit code. */
async function localDb(adminEmail?: string): Promise<Record<string, string | undefined> | number> {
  if (quiet(["docker", "info"]) !== 0) return console.error("Docker is not running, or your user may not use it: run `docker info` to see which, then run this again."), 1;
  const started =
    quiet(["docker", "container", "inspect", LOCAL.container]) === 0
      ? await run(["docker", "start", LOCAL.container])
      : await run(["docker", "run", "-d", "--name", LOCAL.container, "-p", `127.0.0.1:${LOCAL.dbPort}:5432`, "-v", `${LOCAL.volume}:/var/lib/postgresql`, "-e", "POSTGRES_USER=ktrg", "-e", "POSTGRES_PASSWORD=ktrg_local", "-e", "POSTGRES_DB=ktrg", "postgres:18-alpine"]);
  if (started !== 0) return started;
  // Over TCP: while it first sets itself up, Postgres answers only on its socket.
  for (let i = 0; i < 60 && quiet(["docker", "exec", LOCAL.container, "pg_isready", "-h", "127.0.0.1", "-U", "ktrg", "-d", "ktrg"]) !== 0; i++) await Bun.sleep(1000);

  // Every address set here, so nothing from .env (a hosted database, a tunnel's passkey domain) is used.
  const env = {
    ...process.env,
    DATABASE_URL: `postgres://ktrg:ktrg_local@127.0.0.1:${LOCAL.dbPort}/ktrg`,
    PORT: String(LOCAL.api),
    APP_ORIGIN: `http://localhost:${LOCAL.web}`,
    API_ORIGIN: `http://localhost:${LOCAL.api}`,
    PASSKEY_RP_ID: "localhost",
    SHOW_SAMPLE_CONTENT: "0",
    ADMIN_EMAILS: adminEmail ?? process.env.ADMIN_EMAILS,
  };
  // Not db:migrate / db:seed / dev: those read ../../.env themselves.
  const migrated = await run([process.execPath, "run", "db:migrate:ci"], api, env);
  return migrated !== 0 ? migrated : env;
}

async function local(adminEmail: string | undefined): Promise<number> {
  const env = await localDb(adminEmail);
  if (typeof env === "number") return env;
  // Fills only empty tables, so after `local pull` it leaves the copied content alone.
  const seeded = await run([process.execPath, "src/db/seed.ts"], api, env);
  if (seeded !== 0) return seeded;
  console.log(`\nLocal site: http://localhost:${LOCAL.web}  (API ${LOCAL.api}, database ${LOCAL.dbPort}). Ctrl+C stops it; the data stays for next time.\n`);
  // process.execPath (here and above): the Bun running this script, never another bun on PATH (WSL also finds the Windows one).
  const both = [run([process.execPath, "--watch", "src/server.ts"], api, env), run([process.execPath, "x", "next", "dev", "-p", String(LOCAL.web)], resolve(root, "apps/web"), env)];
  return (await Promise.race(both)) ?? 0;
}

/** `local pull` / `local push`: the local database is started and migrated first; production's address is asked for. */
async function sync(direction: "pull" | "push"): Promise<number> {
  const env = await localDb();
  if (typeof env === "number") return env;
  console.log(
    direction === "pull"
      ? "\nCopies production's content (courses, places, rallies, posts, pages, settings) over the local content. Production is only read."
      : "\nSends the local content to production. You will see what changes and be asked before anything is written.",
  );
  const prod = openProduction((prompt("Production database address (Supabase > Connect > Session pooler, port 5432):") ?? "").trim());
  if (typeof prod === "string") return console.error(prod), 1;
  const local = new SQL(env.DATABASE_URL!);
  try {
    return direction === "pull" ? await pullContent(prod, local) : await pushContent(local, prod, (question) => prompt(question)?.trim() === "yes");
  } catch (e) {
    // The driver's own words too (a host, a certificate, a refused login; never the password), as scripts/migrate.ts does.
    console.error(`Stopped, nothing was changed: ${dbErrorText(e)}\n${e instanceof Error ? e.message : String(e)}`);
    return 1;
  } finally {
    await prod.close();
    await local.close();
  }
}

/**
 * `local pull --github`: for a network that blocks database ports (5432/6543) but not HTTPS. GitHub's servers read
 * production (.github/workflows/content-export.yml) and seal it with a key made here; gh fetches it over HTTPS, it is
 * opened and loaded here, and the artifact and the file are deleted.
 */
async function pullViaGithub(): Promise<number> {
  const gh = (args: string[]) => {
    const r = Bun.spawnSync(["gh", ...args], { stdout: "pipe", stderr: "pipe" });
    return { ok: r.exitCode === 0, out: r.stdout.toString().trim(), err: r.stderr.toString().trim() };
  };
  if (!gh(["auth", "status"]).ok) return console.error("gh is not signed in: run gh auth login, then try again."), 1;
  const env = await localDb();
  if (typeof env === "number") return env;
  const keys = await makeSealKeys();
  const runIds = () => (JSON.parse(gh(["run", "list", "--workflow", "content-export.yml", "--event", "workflow_dispatch", "--limit", "5", "--json", "databaseId"]).out || "[]") as { databaseId: number }[]).map((r) => r.databaseId);
  const before = new Set(runIds()); // the new run is the one not seen before: comparing times breaks when this clock is off
  const started = gh(["workflow", "run", "content-export.yml", "--ref", "main", "-f", `public_key=${keys.publicKey}`]);
  if (!started.ok) return console.error(`Could not start the workflow: ${started.err}`), 1;
  console.log("Started \"Export content for a local copy\" on GitHub; waiting for it (about a minute)...");
  let runId = "";
  for (let i = 0; i < 30 && !runId; i++) {
    await Bun.sleep(2000);
    runId = String(runIds().find((id) => !before.has(id)) ?? "");
  }
  if (!runId) return console.error("The workflow did not show up on GitHub within a minute. Look under Actions."), 1;
  if ((await run(["gh", "run", "watch", runId, "--exit-status", "--interval", "5"])) !== 0) return console.error(`The workflow failed; its log: gh run view ${runId} --log-failed`), 1;
  const dir = mkdtempSync(resolve(tmpdir(), "ktrg-content-"));
  try {
    const got = gh(["run", "download", runId, "--name", "content", "--dir", dir]);
    if (!got.ok) return console.error(`Could not download the content: ${got.err}`), 1;
    const snap = JSON.parse(await unseal(keys.privateKey, readFileSync(resolve(dir, "content.sealed"), "utf8"))) as Snapshot;
    const local = new SQL(env.DATABASE_URL!);
    try {
      return await importContent(local, snap);
    } finally {
      await local.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
    // Sealed, but gone as soon as it is not needed.
    const ids = gh(["api", `repos/{owner}/{repo}/actions/runs/${runId}/artifacts`, "--jq", ".artifacts[].id"]).out.split("\n").filter(Boolean);
    for (const id of ids) gh(["api", "-X", "DELETE", `repos/{owner}/{repo}/actions/artifacts/${id}`]);
  }
}

const journalPath = resolve(drizzleDir, "meta/_journal.json");
const files = () => new Set([...readdirSync(drizzleDir), ...readdirSync(resolve(drizzleDir, "meta")).map((f) => `meta/${f}`)]);

async function status(): Promise<number> {
  const url = databaseUrlFrom(process.env);
  if (!url) return console.error("DATABASE_URL is not set (put it in .env at the repo root)."), 1;
  const entries = parseJournal(readFileSync(journalPath, "utf8"));
  const db = new SQL(url);
  let applied: number[] = [];
  try {
    applied = (await db`select created_at from drizzle.__drizzle_migrations`).map((r: { created_at: string | number }) => Number(r.created_at));
  } catch (e) {
    // No migrations table yet: nothing has been applied. Anything else (no connection, a refused password) is said as
    // such, never read as "everything is waiting" (2026-11-17: a timeout showed all 75 migrations as waiting).
    if (!isMissingJournal(e)) {
      console.error(dbErrorText(e));
      return 1; // (the connection is closed in finally)
    }
  } finally {
    await db.close();
  }
  const waiting = new Set(pendingMigrations(entries, applied).map((e) => e.tag));
  for (const e of entries) console.log(`${waiting.has(e.tag) ? "waiting " : "applied "} ${e.tag}`);
  console.log(waiting.size === 0 ? "\nThe database is up to date." : `\n${waiting.size} waiting. Run: bun run ktrg db migrate`);
  return 0;
}

/** Ask drizzle-kit for a migration; if it writes one, the schema files and the migrations disagree. Nothing is kept. */
async function drift(): Promise<number> {
  const journalBefore = readFileSync(journalPath, "utf8");
  const before = files();
  const code = await run([process.execPath, "run", "db:generate", "--", "--name", "drift_check"], api);
  const made = newFiles(before, files());
  if (made.length > 0) {
    for (const f of made) rmSync(resolve(drizzleDir, f));
    writeFileSync(journalPath, journalBefore);
    console.error(`\nThe schema files have changes no migration covers. Run: bun run ktrg db generate <name>`);
    return 1;
  }
  if (code === 0) console.log("\nThe migrations match the schema files.");
  return code;
}

const [group, ...rest] = process.argv.slice(2);
const sub = rest[0];

const commands: Record<string, () => Promise<number>> = {
  dev: async () => {
    const both = [run([process.execPath, "run", "dev:api"]), run([process.execPath, "run", "dev:web"])];
    return (await Promise.race(both)) ?? 0;
  },
  local: () => local(sub),
  "local pull": () => (rest[1] === "--github" ? pullViaGithub() : sync("pull")),
  "local push": () => sync("push"),
  "local reset": async () => run(["docker", "rm", "-f", LOCAL.container]).then((c) => (c === 0 ? run(["docker", "volume", "rm", LOCAL.volume]) : c)),
  check: () => run([process.execPath, "run", "check"]),
  "db status": status,
  "db migrate": () => run([process.execPath, "run", "db:migrate"], api),
  "db generate": async () => {
    const name = rest[1];
    if (!name || !/^\w+$/.test(name)) return console.error("Give the migration a name, for example: bun run ktrg db generate route_tags"), 1;
    return run([process.execPath, "run", "db:generate", "--", "--name", name], api);
  },
  "db drift": drift,
  "db seed": () => run([process.execPath, "run", "db:seed"], api),
};

const key = group === "db" || (group === "local" && ["reset", "pull", "push"].includes(sub ?? "")) ? `${group} ${sub ?? ""}` : (group ?? "");
const command = commands[key];
if (!command) {
  console.log(HELP);
  process.exit(group && group !== "help" ? 1 : 0);
}
process.exit(await command());
