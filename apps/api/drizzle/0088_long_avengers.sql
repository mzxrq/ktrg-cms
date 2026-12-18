CREATE TABLE "report_mailings" (
	"month" text PRIMARY KEY NOT NULL,
	"print_token_hash" text,
	"print_token_expires_at" timestamp with time zone,
	"printed_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "report_email" boolean DEFAULT false NOT NULL;