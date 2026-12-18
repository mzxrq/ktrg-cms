import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  customType,
  jsonb,
} from "drizzle-orm/pg-core";
import type { Preferences } from "../../me/preferences";

export const userRole = pgEnum("user_role", ["participant", "editor", "admin"]);
export const userLocale = pgEnum("user_locale", ["ja", "en"]);
/** Where a visitor says they come from (asked at sign-up; optional, for knowing who the app serves). */
export const userOrigin = pgEnum("user_origin", ["osaka", "wakayama", "nara", "other_japan", "overseas"]);
/**
 * An age band the visitor picks after registering (optional, for knowing who the app serves). `70plus` is no longer
 * offered: it was the top band until 2026-11-06, and those answers cannot be split into 70s, 80s and 90plus.
 */
export const userAgeRange = pgEnum("user_age_range", ["under20", "20s", "30s", "40s", "50s", "60s", "70s", "80s", "90plus", "70plus"]);
/** Optional. "unspecified" is an answer ("I'd rather not say"); null means the question was never answered. */
export const userGender = pgEnum("user_gender", ["female", "male", "other", "unspecified"]);
/** How the visitor says they found the rally (asked after registering; optional, for knowing what brings people in). */
export const userFoundVia = pgEnum("user_found_via", ["qr_or_sign", "flyer", "tourism_site", "sns", "search", "friend", "other"]);
export const webauthnChallengeType = pgEnum("webauthn_challenge_type", [
  "registration",
  "authentication",
]);

/** PostgreSQL bytea (used for the passkey public key). */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/**
 * One row per person. Created on the first successful email-code login, or on
 * the first passkey sign-up (which has no email).
 */
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // The ID the person sees and quotes to support: 8 digits, unique (see lib/public-id.ts). The default needs
    // the sequence user_public_id_seq, which migration 0006 creates; keep the expression in step with publicIdFor.
    publicId: text("public_id")
      .notNull()
      .default(sql`(9999999 + nextval('user_public_id_seq'))::text`),
    // Null for an account made with a passkey alone. Stored lowercase by the app;
    // the unique index below also enforces it (Postgres allows many nulls).
    email: text("email"),
    role: userRole("role").notNull().default("participant"),
    locale: userLocale("locale").notNull().default("ja"),
    displayName: text("display_name"),
    // A photo of the person (an https link, uploaded by staff); shown as the byline of a blog post they wrote. Null when none.
    avatarUrl: text("avatar_url"),
    // Where the person says they come from; null when they did not say.
    origin: userOrigin("origin"),
    /** The answer in detail: a prefecture (JP-27) or a country (TH), ISO codes. `origin` stays the plain answer for the counts. */
    originPlace: text("origin_place"),
    // Asked once after registering; both optional and changeable on the profile.
    ageRange: userAgeRange("age_range"),
    gender: userGender("gender"),
    foundVia: userFoundVia("found_via"),
    // Accessibility and map choices (see me/preferences.ts); null until the person sets them.
    preferences: jsonb("preferences").$type<Preferences>(),
    // Routes the person bookmarked (route ids, newest first), so they follow them to a new phone.
    bookmarks: jsonb("bookmarks").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    // Set by DELETE /me: the owner asked for the account to be deleted. Nothing is deleted
    // yet; cleared again if they cancel. Null when no deletion is pending.
    deletionRequestedAt: timestamp("deletion_requested_at", { withTimezone: true }),
    // An admin asked, not the owner: the owner is told, has DELETION_NOTICE_DAYS, and may appeal but not cancel.
    deletionByAdmin: boolean("deletion_by_admin").notNull().default(false),
    // What the owner wrote back; only an admin reads it, and it goes with the account.
    deletionAppeal: text("deletion_appeal"),
    // Set by an admin: the account can still sign in and look, but cannot take part (collect stamps, write comments; see
    // auth/permissions.ts). It ends at `restrictedUntil` (null: until an admin lifts it). The reason is for admins only.
    restrictedAt: timestamp("restricted_at", { withTimezone: true }),
    restrictedUntil: timestamp("restricted_until", { withTimezone: true }),
    restrictionReason: text("restriction_reason"),
    // An admin asked for the monthly report by email (reports/report-mail.ts); only sent while they may still read it.
    reportEmail: boolean("report_email").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_email_lower_uq").on(sql`lower(${t.email})`), uniqueIndex("users_public_id_uq").on(t.publicId)],
);

/** Cookie sessions. Only the SHA-256 hash of the token is stored, never the token. */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    // Sliding expiry (idle) and hard expiry (absolute). Lengths depend on role.
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    absoluteExpiresAt: timestamp("absolute_expires_at", { withTimezone: true }).notNull(),
    // Last full login (OTP or passkey); used for the "fresh login" check.
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }).notNull().defaultNow(),
    // Until when this session may use the admin screens (see STAFF_CHECK_MS). Null: not checked yet.
    staffCheckedUntil: timestamp("staff_checked_until", { withTimezone: true }),
    // When the token last changed (see SESSION_ROTATE_MS).
    rotatedAt: timestamp("rotated_at", { withTimezone: true }).notNull().defaultNow(),
    // The token before that, until the new one is first used: a reply lost on a weak signal must not sign anyone out.
    previousTokenHash: text("previous_token_hash"),
    // A short name for the device ("iPhone · Safari"), worked out from the browser when the session started: the device list
    // in settings (audit 41). Never the raw user agent. Null for sessions from before it, or a browser it cannot tell.
    deviceLabel: text("device_label"),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId), index("sessions_previous_token_idx").on(t.previousTokenHash)],
);

/** WebAuthn credentials (SimpleWebAuthn). */
export const passkeys = pgTable(
  "passkeys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    credentialId: text("credential_id").notNull().unique(),
    publicKey: bytea("public_key").notNull(),
    counter: integer("counter").notNull().default(0),
    // Device label shown in settings.
    label: text("label"),
    createdAt: createdAt(),
  },
  (t) => [index("passkeys_user_id_idx").on(t.userId)],
);

/**
 * The optional password (see auth/password-service.ts). Its own table, not a column of `users`, so that no query or export
 * of users can ever carry a hash. One row per account that chose to have one.
 */
export const userPasswords = pgTable("user_passwords", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  hash: text("hash").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

/** The "this was not me" links in password emails. Only the SHA-256 hash of the token is stored. */
export const passwordUndoTokens = pgTable(
  "password_undo_tokens",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("password_undo_tokens_user_idx").on(t.userId)],
);

/**
 * One-time email codes. Not linked to users: the user is created only after
 * the first successful verify. Only the HMAC of the code is stored.
 */
export const otpCodes = pgTable(
  "otp_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    codeHash: text("code_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  // Looks up the latest code per email (verify + 60 s resend cooldown).
  (t) => [index("otp_codes_email_expires_idx").on(t.email, t.expiresAt)],
);

/**
 * Short-lived WebAuthn challenges. userId is null for discoverable-credential
 * login and for passkey sign-up; sign-up also records the id the new account
 * will get (pendingUserId, no foreign key: the user exists only once the passkey verifies).
 */
export const webauthnChallenges = pgTable(
  "webauthn_challenges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    challenge: text("challenge").notNull().unique(),
    type: webauthnChallengeType("type").notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    pendingUserId: uuid("pending_user_id"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("webauthn_challenges_expires_idx").on(t.expiresAt)],
);

export const ssoProvider = pgEnum("sso_provider", ["google", "line", "apple"]);

/**
 * Google, LINE and Apple accounts that sign in to one of ours (auth/sso.ts). Only the provider's own id for the person is
 * kept; the email it gave, if any, lives on `users` as the way to reach them for recovery.
 */
export const userIdentities = pgTable(
  "user_identities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: ssoProvider("provider").notNull(),
    subject: text("subject").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("user_identities_provider_subject_uq").on(t.provider, t.subject), index("user_identities_user_idx").on(t.userId)],
);
