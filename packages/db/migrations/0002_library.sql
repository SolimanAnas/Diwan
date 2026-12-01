ALTER TYPE "public"."report_reason" ADD VALUE 'wrong_text';--> statement-breakpoint
ALTER TYPE "public"."report_reason" ADD VALUE 'wrong_metadata';--> statement-breakpoint
ALTER TABLE "poems" ADD COLUMN "slug" text;--> statement-breakpoint
-- Existing poems take their import key (already kebab-case) as their slug.
UPDATE "poems" SET "slug" = COALESCE("import_key", "id"::text);--> statement-breakpoint
ALTER TABLE "poems" ALTER COLUMN "slug" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "suggested_correction" text;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "reference_url" text;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "resolution_note" text;--> statement-breakpoint
ALTER TABLE "poems" ADD CONSTRAINT "poems_slug_unique" UNIQUE("slug");--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_suggestion_length" CHECK ("reports"."suggested_correction" IS NULL OR char_length("reports"."suggested_correction") <= 1000);--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reference_url_https" CHECK ("reports"."reference_url" IS NULL OR ("reports"."reference_url" ~ '^https://' AND char_length("reports"."reference_url") <= 500));