CREATE TYPE "public"."group_category" AS ENUM('poet', 'era', 'meter', 'theme', 'region', 'learning', 'general');--> statement-breakpoint
CREATE TYPE "public"."group_image_kind" AS ENUM('cover', 'icon');--> statement-breakpoint
CREATE TABLE "group_images" (
	"group_id" uuid NOT NULL,
	"kind" "group_image_kind" NOT NULL,
	"mime_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_images_group_id_kind_pk" PRIMARY KEY("group_id","kind")
);
--> statement-breakpoint
ALTER TABLE "groups" ADD COLUMN "category" "group_category";--> statement-breakpoint
ALTER TABLE "groups" ADD COLUMN "rules" jsonb;--> statement-breakpoint
ALTER TABLE "groups" ADD COLUMN "cover_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "groups" ADD COLUMN "icon_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "groups" ADD COLUMN "updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "group_images" ADD CONSTRAINT "group_images_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "groups_category_idx" ON "groups" USING btree ("category");--> statement-breakpoint
ALTER TABLE "groups" ADD CONSTRAINT "groups_rules_shape" CHECK ("groups"."rules" IS NULL OR (jsonb_typeof("groups"."rules") = 'array' AND jsonb_array_length("groups"."rules") <= 10));