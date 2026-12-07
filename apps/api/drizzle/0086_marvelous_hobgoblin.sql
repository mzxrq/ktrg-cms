ALTER TABLE "users" ALTER COLUMN "public_id" SET DEFAULT (9999999 + nextval('user_public_id_seq'))::text;--> statement-breakpoint
-- 会員番号 count up from 10000000 (1000-0000) in sign-up order (2026-12-07, user). Existing accounts are renumbered the
-- same way. Two steps: a new number may equal another account's old scrambled one, and the unique index is checked per row.
UPDATE "users" SET "public_id" = 'renumber-' || "id"::text;--> statement-breakpoint
UPDATE "users" AS u SET "public_id" = (9999999 + n.rn)::text
FROM (SELECT "id", row_number() OVER (ORDER BY "created_at", "id") AS rn FROM "users") AS n
WHERE u."id" = n."id";--> statement-breakpoint
-- The next account follows the last one (the first is 10000000 when there are none).
SELECT setval('user_public_id_seq', GREATEST((SELECT count(*) FROM "users"), 1), (SELECT count(*) FROM "users") > 0);
