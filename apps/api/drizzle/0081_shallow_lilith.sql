CREATE TABLE "photo_details" (
	"url" text PRIMARY KEY NOT NULL,
	"credit" text,
	"source_url" text,
	"name_ja" text,
	"name_en" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
