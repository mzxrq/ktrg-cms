// Run by .github/workflows/content-export.yml: reads the content of the database at DATABASE_URL (see exportContent: no
// accounts, stamps, comments, nor any column pointing at a user), seals it with PUBLIC_KEY (made by `ktrg local pull
// --github` on the computer that asked; only its private half opens it) and writes it to the file named first.
// Never prints the content or the address.
import { writeFileSync } from "node:fs";
import { databaseUrlFrom } from "../src/parse-env";
import { exportContent, openProduction } from "./content-sync";
import { dbErrorText } from "./db-url-check";
import { seal } from "./ktrg-lib";

const out = process.argv[2];
const url = databaseUrlFrom(process.env);
const publicKey = process.env.PUBLIC_KEY ?? "";
if (!out || !url) {
  console.error("Usage: DATABASE_URL=... PUBLIC_KEY=... bun scripts/content-export.ts <file>");
  process.exit(1);
}
const db = openProduction(url);
if (typeof db === "string") {
  console.error(db);
  process.exit(1);
}
try {
  const snap = await exportContent(db);
  writeFileSync(out, await seal(publicKey, JSON.stringify(snap)));
  console.log(`Sealed ${Object.values(snap.tables).reduce((n, t) => n + t.rows.length, 0)} rows from ${Object.keys(snap.tables).length} tables.`);
} catch (e) {
  console.error(`content export failed: ${dbErrorText(e)}\n${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
} finally {
  await db.close();
}
