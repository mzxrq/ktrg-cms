import { expect, test } from "bun:test";
import { Glob } from "bun";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// A message prints what goes in its ${...}: a comparison or `&&` prints 「true」 or 「false」 to the visitor (navigation showed
// 「3時間false分」 from `${m % 60 === 0}`, 2026-12-04). TypeScript allows it, so this reads the source as text (no macro loaded).
const COMPARES = /===|!==|[<>]=|\s[<>]\s|&&/;

/**
 * The ${...} parts of t`...` and msg`...` templates that would print true or false. A ternary picks a value, and a
 * comparison inside a callback (`list.filter((r) => r.ok).length`) is not what gets printed, so both pass.
 */
function booleanValues(src: string): string[] {
  const out: string[] = [];
  for (const [, body] of src.matchAll(/\b(?:t|msg)`((?:[^`\\]|\\.)*)`/g)) {
    for (const [, expr] of body!.matchAll(/\$\{([^{}]*)\}/g)) if (COMPARES.test(expr!) && !expr!.includes("?") && !expr!.includes("=>")) out.push(expr!.trim());
  }
  return out;
}

test("finds a comparison printed in a message, and lets a ternary or a plain value through", () => {
  expect(booleanValues("t`${Math.floor(m / 60)}時間${m % 60 === 0}分`")).toEqual(["m % 60 === 0"]);
  expect(booleanValues("msg`${ok && name}`")).toEqual(["ok && name"]);
  expect(booleanValues("t`${hours}時間${minutes}分` t`${a === b ? x : y}` t`${n > 1 ? many : one}`")).toEqual([]);
  expect(booleanValues('t`${report.filter((r) => r.status === "created").length}件`')).toEqual([]);
});

test("no message in the web app prints true or false", () => {
  const root = join(import.meta.dir, "..");
  const found: string[] = [];
  for (const file of new Glob("**/*.{ts,tsx}").scanSync(root)) {
    if (file.endsWith(".test.ts") || file.endsWith(".test.tsx")) continue;
    for (const expr of booleanValues(readFileSync(join(root, file), "utf8"))) found.push(`${file}: \${${expr}}`);
  }
  expect(found).toEqual([]);
});
