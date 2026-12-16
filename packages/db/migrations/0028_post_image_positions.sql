DROP INDEX "post_images_post_idx";--> statement-breakpoint
ALTER TABLE "post_images" ADD COLUMN "position" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "post_images_post_idx" ON "post_images" USING btree ("post_id","position");