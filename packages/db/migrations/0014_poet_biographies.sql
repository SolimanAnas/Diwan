ALTER TABLE "poets" ADD COLUMN "bio_life_ar" text;--> statement-breakpoint
ALTER TABLE "poets" ADD COLUMN "bio_poetry_ar" text;--> statement-breakpoint
ALTER TABLE "poets" ADD COLUMN "epithet" text;--> statement-breakpoint
ALTER TABLE "poets" ADD COLUMN "birthplace" text;--> statement-breakpoint
ALTER TABLE "poets" ADD COLUMN "known_for" text[];--> statement-breakpoint
ALTER TABLE "poets" ADD COLUMN "fame_rank" smallint;--> statement-breakpoint
ALTER TABLE "poets" ADD CONSTRAINT "poets_bio_parts_need_bio" CHECK ("poets"."bio_ar" IS NOT NULL OR ("poets"."bio_life_ar" IS NULL AND "poets"."bio_poetry_ar" IS NULL));