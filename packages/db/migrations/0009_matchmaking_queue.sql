CREATE TABLE "duel_queue" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"mode" "duel_mode" NOT NULL,
	"rating" integer DEFAULT 1000 NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"duel_id" uuid,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_heartbeat_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"matched_at" timestamp with time zone,
	CONSTRAINT "duel_queue_userId_unique" UNIQUE("user_id"),
	CONSTRAINT "duel_queue_status_known" CHECK ("duel_queue"."status" IN ('waiting', 'matched', 'cancelled', 'expired')),
	CONSTRAINT "duel_queue_matched_has_duel" CHECK ("duel_queue"."status" <> 'matched' OR "duel_queue"."duel_id" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "duel_queue" ADD CONSTRAINT "duel_queue_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "duel_queue_waiting_idx" ON "duel_queue" USING btree ("mode","rating","joined_at") WHERE "duel_queue"."status" = 'waiting';--> statement-breakpoint
CREATE INDEX "duel_queue_expires_idx" ON "duel_queue" USING btree ("expires_at") WHERE "duel_queue"."status" = 'waiting';--> statement-breakpoint
CREATE UNIQUE INDEX "duel_queue_user_waiting_idx" ON "duel_queue" USING btree ("user_id") WHERE "duel_queue"."status" = 'waiting';