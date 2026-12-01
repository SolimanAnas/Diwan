ALTER TABLE "posts" DROP CONSTRAINT "posts_has_content";--> statement-breakpoint
ALTER TABLE "posts" DROP CONSTRAINT "posts_verse_id_verses_id_fk";
--> statement-breakpoint
ALTER TABLE "posts" DROP CONSTRAINT "posts_poem_id_poems_id_fk";
--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "poetry_lines" jsonb;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "match_score" real;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "matcher_version" text;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_verse_id_verses_id_fk" FOREIGN KEY ("verse_id") REFERENCES "public"."verses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_poem_id_poems_id_fk" FOREIGN KEY ("poem_id") REFERENCES "public"."poems"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "posts_feed_idx" ON "posts" USING btree ("created_at","id") WHERE "posts"."reply_to_id" IS NULL AND "posts"."deleted_at" IS NULL AND "posts"."moderation_state" = 'visible';--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_corpus_link_matches_label" CHECK (("posts"."attribution" IN ('verified', 'likely')) = ("posts"."verse_id" IS NOT NULL OR "posts"."poem_id" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_poetry_kinds_have_poetry" CHECK ("posts"."kind" NOT IN ('verse', 'original') OR "posts"."poetry_lines" IS NOT NULL OR "posts"."verse_id" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_thought_has_body" CHECK ("posts"."kind" <> 'thought' OR "posts"."body" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_poetry_lines_shape" CHECK ("posts"."poetry_lines" IS NULL OR (jsonb_typeof("posts"."poetry_lines") = 'array' AND jsonb_array_length("posts"."poetry_lines") BETWEEN 1 AND 60));--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_claimed_poet_length" CHECK ("posts"."claimed_poet" IS NULL OR char_length("posts"."claimed_poet") <= 80);--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_match_score_range" CHECK ("posts"."match_score" IS NULL OR ("posts"."match_score" >= 0 AND "posts"."match_score" <= 1));--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_has_content" CHECK ("posts"."body" IS NOT NULL OR "posts"."verse_id" IS NOT NULL OR "posts"."audio_asset_id" IS NOT NULL OR "posts"."poetry_lines" IS NOT NULL);