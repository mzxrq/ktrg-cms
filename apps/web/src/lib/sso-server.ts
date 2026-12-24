import type { SsoProvider } from "./auth-client";
import { readJson } from "./read-json";

const known: readonly SsoProvider[] = ["line", "google", "apple"];

/** Known names only, LINE first: one tap, nothing to type. */
export const inOrder = (listed: unknown): SsoProvider[] => (Array.isArray(listed) ? known.filter((p) => listed.includes(p)) : []);

/** Server side: the outside logins this site has set up, sent with the page so no button appears late and moves the others. */
export async function ssoProvidersOnServer(): Promise<SsoProvider[]> {
  try {
    const res = await fetch(`${process.env.API_ORIGIN ?? "http://localhost:3001"}/api/v1/auth/sso/providers`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(3000) });
    return inOrder((await readJson<{ providers?: unknown }>(res))?.providers);
  } catch {
    return [];
  }
}
