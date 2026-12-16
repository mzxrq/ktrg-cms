CREATE TABLE "visit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"path" text NOT NULL,
	"visitor" text NOT NULL,
	"entry" boolean NOT NULL,
	"device" text NOT NULL,
	"os" text NOT NULL,
	"browser" text NOT NULL,
	"country" text NOT NULL,
	"region" text NOT NULL,
	"city" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX "visit_events_at_idx" ON "visit_events" USING btree ("at");
--> statement-breakpoint
ALTER TABLE "visit_events" ENABLE ROW LEVEL SECURITY;
