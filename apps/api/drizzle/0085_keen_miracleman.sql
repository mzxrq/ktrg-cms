CREATE TABLE "item_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"list_key" text NOT NULL,
	"item_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"actor_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_snapshots_reason" CHECK ("item_snapshots"."reason" in ('edit', 'delete'))
);
--> statement-breakpoint
CREATE TABLE "page_redirects" (
	"old_slug" text PRIMARY KEY NOT NULL,
	"post_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "blog_post_translations" ADD COLUMN "seo_title" text;--> statement-breakpoint
ALTER TABLE "blog_post_translations" ADD COLUMN "seo_description" text;--> statement-breakpoint
ALTER TABLE "blog_posts" ADD COLUMN "unpublish_on" date;--> statement-breakpoint
ALTER TABLE "blog_posts" ADD COLUMN "share_image_url" text;--> statement-breakpoint
ALTER TABLE "item_snapshots" ADD CONSTRAINT "item_snapshots_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_redirects" ADD CONSTRAINT "page_redirects_post_id_blog_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."blog_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "item_snapshots_item_idx" ON "item_snapshots" USING btree ("list_key","item_id","created_at");--> statement-breakpoint
CREATE INDEX "item_snapshots_trash_idx" ON "item_snapshots" USING btree ("list_key","reason","created_at");