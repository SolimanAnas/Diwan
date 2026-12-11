ALTER TYPE "public"."notification_kind" ADD VALUE 'duel_invite' BEFORE 'duel_result';--> statement-breakpoint
ALTER TABLE "duels" ADD COLUMN "invited_user_id" text;--> statement-breakpoint
ALTER TABLE "duels" ADD COLUMN "invite_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "duels" ADD CONSTRAINT "duels_invited_user_id_users_id_fk" FOREIGN KEY ("invited_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "duels_pending_invite_idx" ON "duels" USING btree ("invited_user_id","invite_expires_at") WHERE "duels"."status" = 'lobby' AND "duels"."invited_user_id" IS NOT NULL;