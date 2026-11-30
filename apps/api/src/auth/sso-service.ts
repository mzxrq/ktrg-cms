import { buildSsoAlertEmail, type SsoAlertAction } from "../emails/sso-alert";
import { mailFailure, type Mailer } from "../lib/mailer";
import type { IdClaims, SsoProvider } from "./sso";
import type { AuthUser, Locale } from "./user";

/** A Google, LINE or Apple account signed in to ours, as the settings screen lists it. */
export interface SsoIdentity {
  id: string;
  provider: SsoProvider;
  createdAt: Date;
}

/** Storage for linked accounts; the Drizzle version is in sso-store.ts. Link and unlink write their audit rows themselves. */
export interface SsoStore {
  /** The account this provider account signs in to. */
  findUser(provider: SsoProvider, subject: string): Promise<AuthUser | null>;
  /**
   * A new participant signed in by this provider account, with the email if any. "email_in_use": the address is already
   * another account's (never merged quietly: that would hand the account to whoever controls the provider account).
   * "taken": the provider account was linked meanwhile.
   */
  createUser(input: { provider: SsoProvider; subject: string; email: string | null; displayName: string | null; locale: Locale }): Promise<AuthUser | "email_in_use" | "taken">;
  /** Give the account the provider's name, only when it has none (a name the person typed always wins). */
  fillName(userId: string, name: string): Promise<void>;
  /** "taken": the provider account already signs in to another account. Linking it again to the same one is fine. */
  link(userId: string, provider: SsoProvider, subject: string): Promise<"ok" | "taken">;
  list(userId: string): Promise<SsoIdentity[]>;
  /** "last": it is the only way in (no email, no passkey, nothing else linked), so removing it would lock the owner out. */
  unlink(userId: string, identityId: string): Promise<"ok" | "not_found" | "last">;
}

export type SsoLoginResult = { ok: true; user: AuthUser; created: boolean } | { ok: false; error: "sso_staff" | "sso_email_in_use" | "sso_failed" };

/**
 * `adminEmails` (ADMIN_EMAILS): such an address never makes an account here. An email-code login with it later would
 * promote the account the provider made; and making one without the email would split the admin into a second account.
 */
export function createSsoService({
  store,
  adminEmails = new Set(),
  mailer,
  now = () => new Date(),
  log = console.error,
}: {
  store: SsoStore;
  adminEmails?: ReadonlySet<string>;
  /** Sends the connect/disconnect alert. Without one, no alert is sent. */
  mailer?: Mailer;
  now?: () => Date;
  log?: (message: string) => void;
}) {
  /** Tell the account owner by email, like a new passkey. No email on the account: skipped; a failure never blocks the action. */
  async function alert(user: AuthUser, action: SsoAlertAction, provider: SsoProvider) {
    if (!mailer || !user.email) return;
    try {
      await mailer.send(buildSsoAlertEmail({ to: user.email, locale: user.locale, action, provider, at: now() }));
    } catch (err) {
      log(`[sso] alert email failed: ${mailFailure(err)}`);
    }
  }

  return {
    /** Sign in, or make the account on the first visit. Editors and admins never sign in this way (like the password). */
    async login(provider: SsoProvider, claims: IdClaims, locale: Locale): Promise<SsoLoginResult> {
      const found = await store.findUser(provider, claims.subject);
      if (found) {
        if (found.role !== "participant") return { ok: false, error: "sso_staff" };
        if (claims.name) await store.fillName(found.id, claims.name);
        return { ok: true, user: found, created: false };
      }
      // The staff's own address: refuse, never a second account without the email (it would land on another user id).
      if (claims.email && adminEmails.has(claims.email)) return { ok: false, error: "sso_staff" };
      const made = await store.createUser({ provider, subject: claims.subject, email: claims.email, displayName: claims.name, locale });
      if (made === "email_in_use") return { ok: false, error: "sso_email_in_use" };
      if (made === "taken") return { ok: false, error: "sso_failed" };
      return { ok: true, user: made, created: true };
    },

    /** Is this provider account linked to this user? (The re-check proves the same person came back.) */
    async owns(userId: string, provider: SsoProvider, subject: string) {
      return (await store.findUser(provider, subject))?.id === userId;
    },

    /** Connect a provider account; the owner is emailed (audit 19). */
    async link(user: AuthUser, provider: SsoProvider, subject: string) {
      const result = await store.link(user.id, provider, subject);
      if (result === "ok") await alert(user, "connected", provider);
      return result;
    },
    list: store.list,
    /** Disconnect one; the owner is emailed with the provider's name. */
    async unlink(user: AuthUser, identityId: string) {
      const gone = (await store.list(user.id)).find((i) => i.id === identityId);
      const result = await store.unlink(user.id, identityId);
      if (result === "ok" && gone) await alert(user, "disconnected", gone.provider);
      return result;
    },
  };
}

export type SsoService = ReturnType<typeof createSsoService>;
