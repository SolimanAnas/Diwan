ALTER TABLE "saved_items" DROP CONSTRAINT "saved_items_exactly_one_target";--> statement-breakpoint
ALTER TABLE "saved_items" ADD COLUMN "poet_id" uuid;--> statement-breakpoint
ALTER TABLE "saved_items" ADD COLUMN "poem_id" uuid;--> statement-breakpoint
ALTER TABLE "saved_items" ADD CONSTRAINT "saved_items_poet_id_poets_id_fk" FOREIGN KEY ("poet_id") REFERENCES "public"."poets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_items" ADD CONSTRAINT "saved_items_poem_id_poems_id_fk" FOREIGN KEY ("poem_id") REFERENCES "public"."poems"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "saved_items_user_poet_idx" ON "saved_items" USING btree ("user_id","poet_id") WHERE "saved_items"."poet_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "saved_items_user_poem_idx" ON "saved_items" USING btree ("user_id","poem_id") WHERE "saved_items"."poem_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "saved_items" ADD CONSTRAINT "saved_items_exactly_one_target" CHECK (num_nonnulls("saved_items"."post_id", "saved_items"."verse_id", "saved_items"."poet_id", "saved_items"."poem_id") = 1);