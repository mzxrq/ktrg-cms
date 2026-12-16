import { expect, test } from "bun:test";
import { CONTENT_TABLES, LINK_PARENT, hasLocalAddress, makeSealKeys, newFiles, parseJournal, pendingMigrations, seal, unseal, upsertSql } from "./ktrg-lib";

test("content sync never copies a table of personal data", () => {
  for (const t of ["users", "sessions", "passkeys", "user_passwords", "user_identities", "stamps", "blog_comments", "audit_log", "otp_codes", "course_completions", "rally_completions", "visit_counts", "visit_events", "visit_monthly", "report_settings"])
    expect(CONTENT_TABLES as readonly string[]).not.toContain(t);
  for (const t of Object.keys(LINK_PARENT)) expect(CONTENT_TABLES as readonly string[]).toContain(t);
});

test("upsertSql updates only differing rows, and does nothing more for a pure link table", () => {
  expect(upsertSql("routes", ["id", "slug"], ["id"])).toContain('on conflict ("id") do update set "slug" = excluded."slug" where (public."routes"."slug") is distinct from (excluded."slug")');
  expect(upsertSql("rally_spots", ["rally_id", "spot_id"], ["rally_id", "spot_id"])).toEndWith('on conflict ("rally_id", "spot_id") do nothing');
});

test("sealed content opens only with its own private key, and a bad public key is refused", async () => {
  const mine = await makeSealKeys();
  const other = await makeSealKeys();
  const text = JSON.stringify({ migration: 1, tables: { routes: [{ id: "a", name: "葛城" }] } });
  const sealed = await seal(mine.publicKey, text);
  expect(sealed).not.toContain("葛城");
  expect(await unseal(mine.privateKey, sealed)).toBe(text);
  await expect(unseal(other.privateKey, sealed)).rejects.toThrow();
  await expect(seal("$(rm -rf /)", text)).rejects.toThrow();
});

test("hasLocalAddress catches links only this computer can open", () => {
  expect(hasLocalAddress('{"photo":"http://localhost:3471/uploads/a.jpg"}')).toBe(true);
  expect(hasLocalAddress('{"photo":"http://127.0.0.1/a.jpg"}')).toBe(true);
  expect(hasLocalAddress('{"photo":"https://media.example.com/a.jpg"}')).toBe(false);
});

const journal = JSON.stringify({ entries: [{ idx: 0, version: "7", when: 100, tag: "0000_init" }, { idx: 1, version: "7", when: 200, tag: "0001_a" }, { idx: 2, version: "7", when: 300, tag: "0002_b" }] });

test("a migration is waiting when it is newer than the newest applied one", () => {
  const entries = parseJournal(journal);
  expect(entries.map((e) => e.tag)).toEqual(["0000_init", "0001_a", "0002_b"]);
  expect(pendingMigrations(entries, [100, 200, 300])).toEqual([]);
  expect(pendingMigrations(entries, [100, 200]).map((e) => e.tag)).toEqual(["0002_b"]);
  expect(pendingMigrations(entries, []).map((e) => e.tag)).toEqual(["0000_init", "0001_a", "0002_b"]);
});

test("newFiles lists what appeared", () => {
  expect(newFiles(new Set(["a.sql", "meta/_journal.json"]), new Set(["a.sql", "meta/_journal.json", "b.sql", "meta/b.json"]))).toEqual(["b.sql", "meta/b.json"]);
  expect(newFiles(new Set(["a"]), new Set(["a"]))).toEqual([]);
});
