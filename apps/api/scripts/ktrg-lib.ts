// The pure parts of the ktrg command line (scripts/ktrg.ts), so they can be tested without a database.

export interface JournalEntry {
  idx: number;
  when: number;
  tag: string;
}

/** The migrations Drizzle knows about, in order (drizzle/meta/_journal.json). */
export function parseJournal(text: string): JournalEntry[] {
  const parsed = JSON.parse(text) as { entries?: JournalEntry[] };
  return (parsed.entries ?? []).map((e) => ({ idx: e.idx, when: e.when, tag: e.tag }));
}

/**
 * Drizzle stores each applied migration with its journal time (`when`) and applies them in order, so a migration is
 * waiting when it is newer than the newest applied one.
 */
export function pendingMigrations(entries: readonly JournalEntry[], appliedAt: readonly number[]): JournalEntry[] {
  const newest = Math.max(0, ...appliedAt);
  return entries.filter((e) => e.when > newest);
}

/** Files that are in `after` and were not in `before`: what a `generate` wrote. */
export function newFiles(before: ReadonlySet<string>, after: ReadonlySet<string>): string[] {
  return [...after].filter((f) => !before.has(f)).sort();
}

/**
 * The content `ktrg local pull` / `push` copies, parents before children. An allowlist on purpose: a new table is left
 * behind until it is added here, so a table of personal data (users, sign-ins, stamps, comments, the audit log) is never
 * copied by mistake. Columns that point at a user are never copied either (see content-sync.ts).
 */
export const CONTENT_TABLES = [
  "routes", "route_translations", "route_video_history", "spots", "spot_translations", "spot_routes",
  "rallies", "rally_translations", "rally_routes", "rally_spots", "places", "place_translations",
  "blog_authors", "blog_tags", "blog_posts", "blog_post_translations", "page_redirects",
  "trail_notices", "trail_notice_translations", "banners", "banner_translations",
  "photo_details", "furigana_words", "site_settings", "item_snapshots",
] as const;

/** Not pushed: production keeps its own edit history and trash. */
export const PUSH_SKIP: ReadonlySet<string> = new Set(["item_snapshots"]);

/** Link tables: on push, a parent's set of links is replaced (a place taken out of a rally locally leaves it there too). */
export const LINK_PARENT: Readonly<Record<string, string>> = { rally_routes: "rally_id", rally_spots: "rally_id", spot_routes: "spot_id" };

/** A Postgres identifier, quoted. Only ever given our own table and column names (from CONTENT_TABLES and the catalog). */
export const quoteIdent = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** Insert the rows of $1 (a JSON array), updating the rows whose key exists and whose values differ. */
export function upsertSql(table: string, cols: readonly string[], pk: readonly string[]): string {
  const t = `public.${quoteIdent(table)}`;
  const list = cols.map(quoteIdent).join(", ");
  const insert = `insert into ${t} (${list}) select ${list} from json_populate_recordset(null::${t}, $1::text::json)`;
  const rest = cols.filter((c) => !pk.includes(c));
  if (rest.length === 0) return `${insert} on conflict (${pk.map(quoteIdent).join(", ")}) do nothing`;
  const set = rest.map((c) => `${quoteIdent(c)} = excluded.${quoteIdent(c)}`).join(", ");
  const mine = rest.map((c) => `${t}.${quoteIdent(c)}`).join(", ");
  const theirs = rest.map((c) => `excluded.${quoteIdent(c)}`).join(", ");
  return `${insert} on conflict (${pk.map(quoteIdent).join(", ")}) do update set ${set} where (${mine}) is distinct from (${theirs})`;
}

/** An address only this computer can open (a photo uploaded to a local folder): never send it to production. */
export const hasLocalAddress = (text: string) => /localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]/i.test(text);

// Sealing the content file `ktrg local pull --github` fetches: the repository is public, so its workflow files (artifacts)
// and run inputs can be read by anyone. The computer makes a key pair and sends only the public half; the workflow seals
// the content with it (a fresh AES-GCM key, wrapped with RSA-OAEP); only the private half, never sent, opens it.
const RSA = { name: "RSA-OAEP", hash: "SHA-256" } as const;
const b64 = (bytes: ArrayBuffer | Uint8Array) => Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).toString("base64");
const unb64 = (text: string) => new Uint8Array(Buffer.from(text, "base64"));

/** A one-time key pair: the public half (base64, safe to show anyone) and the private half (stays in memory). */
export async function makeSealKeys(): Promise<{ publicKey: string; privateKey: CryptoKey }> {
  const pair = await crypto.subtle.generateKey({ ...RSA, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, false, ["encrypt", "decrypt"]);
  return { publicKey: b64(await crypto.subtle.exportKey("spki", pair.publicKey)), privateKey: pair.privateKey };
}

/** Seal text for the holder of the private half of `publicKey`. */
export async function seal(publicKey: string, text: string): Promise<string> {
  if (!/^[A-Za-z0-9+/=]{300,1000}$/.test(publicKey)) throw new Error("public_key is not a key made by ktrg local pull --github");
  const rsa = await crypto.subtle.importKey("spki", unb64(publicKey), RSA, false, ["encrypt"]);
  const aes = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aes, new TextEncoder().encode(text));
  const key = await crypto.subtle.encrypt(RSA, rsa, await crypto.subtle.exportKey("raw", aes));
  return JSON.stringify({ key: b64(key), iv: b64(iv), data: b64(data) });
}

/** Open what `seal` made; throws if it was made for another key or changed on the way. */
export async function unseal(privateKey: CryptoKey, sealed: string): Promise<string> {
  const s = JSON.parse(sealed) as { key: string; iv: string; data: string };
  const raw = await crypto.subtle.decrypt(RSA, privateKey, unb64(s.key));
  const aes = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(s.iv) }, aes, unb64(s.data)));
}

export const HELP = `ktrg: the project's commands

  bun run ktrg dev                 start the API and the web app together
  bun run ktrg local [email]       the whole site on this computer (http://localhost:3472) on its own database in Docker;
                                   [email] signs in as admin (else ADMIN_EMAILS); never touches the database in .env
  bun run ktrg local reset         delete that local database (next 'local' starts empty and seeds it again)
  bun run ktrg local pull          replace the local content with production's (courses, places, rallies, posts...;
                                   never accounts, stamps or comments); asks for the production address, only reads it
  bun run ktrg local pull --github the same through GitHub Actions, for a network that blocks database ports (needs gh)
  bun run ktrg local push          send the local content to production: shows what is new and changed, asks before
                                   writing, never deletes (except a rally's or place's own links), all or nothing
  bun run ktrg check            typecheck and run every test
  bun run ktrg db status           which migrations are applied and which are waiting (needs DATABASE_URL)
  bun run ktrg db migrate          apply the waiting migrations
  bun run ktrg db generate <name>  write a migration from changes in the schema files
  bun run ktrg db drift            fail if the schema files have changes no migration covers (for CI)
  bun run ktrg db seed             load the sample routes, places and rallies
  bun run ktrg help                this text
`;
