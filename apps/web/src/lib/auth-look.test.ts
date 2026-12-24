import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// 2026-11-12: account and sign-in screens take the menu/profile look. Class names only; no auth logic.
const src = join(import.meta.dir, "..");
const read = (...p: string[]) => readFileSync(join(src, ...p), "utf8");
const TITLE = /<h1 className="[^"]*font-serif [^"]*text-3xl font-bold[^"]* text-accent/;
const BAR = "border-l-4 border-brand pl-3 font-serif text-xl font-bold text-accent";

test("auth pages: Mincho page titles in the readable red", () => {
  for (const p of ["restore", "password/undo", "settings/passkeys"]) {
    expect(read("app", "(public)", ...p.split("/"), "page.tsx")).toMatch(TITLE);
  }
  // 2026-12-24 (user): login, register and the first screens write their own titles, one for each step.
  expect(read("components", "auth", "authUi.tsx")).toMatch(/authTitle = "font-serif text-3xl font-bold leading-snug text-accent"/);
  for (const f of ["auth/LoginFlow.tsx", "auth/RegisterFlow.tsx", "settings/WelcomeFlow.tsx"]) {
    for (const [, cls] of read("components", ...f.split("/")).matchAll(/<h1 className=(\S+)/g)) expect(cls).toContain("authTitle");
  }
});

test("auth panels: capsule corners, red-bar group titles", () => {
  for (const f of ["SignInPrompt.tsx", "ProfilePhoto.tsx", "settings/LoginMethods.tsx", "settings/PasswordMethod.tsx", "settings/PasskeyManager.tsx"]) {
    const s = read("components", ...f.split("/"));
    expect(s).toMatch(/rounded-lg bg-surface/);
    expect(s).not.toMatch(/rounded-3xl bg-surface/);
  }
  for (const f of ["ProfilePhoto.tsx", "settings/LoginMethods.tsx", "settings/PasswordMethod.tsx"]) {
    expect(read("components", ...f.split("/"))).toContain(BAR);
  }
});
