// Google Tag Manager (Google Analytics 4) runs only after the visitor says yes (2026-12-16, user). The choice is a cookie
// on this device; Global Privacy Control counts as "no" and the banner is not shown.

/** The container id, set when the web app is built; unset (development, previews) means no tag and no banner. */
const RAW_ID = process.env.NEXT_PUBLIC_GTM_ID?.trim() ?? "";
export const GTM_ID = /^GTM-[A-Z0-9]+$/.test(RAW_ID) ? RAW_ID : "";

export type Consent = "granted" | "denied";
const COOKIE = "analytics-consent";
const YEAR = 31_536_000;

// Pages about one person or one sign-in step never load the tag (the same pages the API's visit counter skips, plus the
// password undo link).
const NO_TAG = ["/login", "/register", "/restore", "/password", "/profile", "/settings", "/bookmarks", "/welcome"];

/** Whether the tag may load on this page. */
export function tagAllowedOn(path: string): boolean {
  return !NO_TAG.some((p) => path === p || path.startsWith(`${p}/`));
}

/** The saved choice from a cookie string; null when the visitor has not chosen. GPC is always "denied". */
export function parseConsent(cookie: string, gpc: boolean): Consent | null {
  if (gpc) return "denied";
  const hit = cookie.split("; ").find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  return hit === "granted" || hit === "denied" ? hit : null;
}

const listeners = new Set<() => void>();

export function readConsent(): Consent | null {
  const gpc = (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
  return parseConsent(document.cookie, gpc);
}

/** True while the banner is waiting for an answer (other bars stay out of its way). */
export function consentPending(): boolean {
  return GTM_ID !== "" && readConsent() === null;
}

export function subscribeConsent(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function saveConsent(value: Consent) {
  const was = readConsent();
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COOKIE}=${value}; Path=/; SameSite=Lax; Max-Age=${YEAR}${secure}`;
  if (was === "granted" && value === "denied") {
    // A loaded tag cannot be unloaded: drop Google's cookies and reload so it is gone.
    const host = window.location.hostname;
    const domains = ["", host, `.${host.split(".").slice(-2).join(".")}`];
    for (const c of document.cookie.split("; ")) {
      const name = c.split("=")[0] ?? "";
      if (name === "_ga" || name.startsWith("_ga_") || name === "_gid") {
        for (const d of domains) document.cookie = `${name}=; Path=/; Max-Age=0${d ? `; Domain=${d}` : ""}`;
      }
    }
    window.location.reload();
    return;
  }
  for (const fn of listeners) fn();
}
