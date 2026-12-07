ALTER TABLE "routes" ADD COLUMN "published" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Every course that is "ready" today (a published stamp place of its own or shared, not info-only) stays published, so the
-- live site looks the same the day this ships. The same rule as listRoutes' publishedSpotCount.
UPDATE "routes" SET "published" = true WHERE EXISTS (
  SELECT 1 FROM "route_spots" rs JOIN "spots" s ON s."id" = rs."spot_id"
  WHERE rs."route_id" = "routes"."id" AND s."published" AND s."stampable" AND s."status" <> 'info'
);
