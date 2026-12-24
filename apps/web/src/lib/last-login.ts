import type { SsoProvider } from "./auth-client";

// Which way this browser signed in last, so the login page can say it: another way can make a second account, and the
// stamps then seem to be gone. Only the name of the way is kept, on this device.
export const loginWays = ["line", "google", "apple", "passkey", "email", "password"] as const;
export type LoginWay = SsoProvider | "passkey" | "email" | "password";

const KEY = "last-login";

/** Anything that is not one of our ways is no answer. */
export const loginWayOf = (raw: string | null): LoginWay | null => loginWays.find((w) => w === raw) ?? null;

export function lastLogin(): LoginWay | null {
  try {
    return loginWayOf(localStorage.getItem(KEY));
  } catch {
    return null; // storage switched off: no reminder
  }
}

/** null forgets it (the trip to LINE or Google did not end in a login). */
export function rememberLogin(way: LoginWay | null) {
  try {
    if (way) localStorage.setItem(KEY, way);
    else localStorage.removeItem(KEY);
  } catch {
    // storage switched off: no reminder
  }
}
