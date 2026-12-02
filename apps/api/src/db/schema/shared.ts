import { sql } from "drizzle-orm";
import { pgEnum, timestamp } from "drizzle-orm/pg-core";

// What both the core tables (core.ts) and this app's tables (trail.ts) are built with.

/**
 * The languages content can be written in (admin entry; the visitor site still speaks ja and en only). Kept apart
 * from user_locale, the website language a visitor picks, so a content language never becomes a website choice.
 */
export const contentLocales = ["ja", "en", "de", "fr", "th", "es"] as const;
export const contentLocale = pgEnum("content_locale", contentLocales);

export const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
export const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

/** A translation row's check: the Japanese row has the field (see the translation tables in core.ts and trail.ts). */
export const jaRequires = (t: { locale: unknown }, field: unknown) => sql`${t.locale} <> 'ja' or ${field} is not null`;
