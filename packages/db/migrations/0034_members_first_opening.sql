CREATE TYPE "public"."duel_ladder" AS ENUM('matchmaking', 'friends');--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'group_opening';--> statement-breakpoint
ALTER TABLE "groups" ADD COLUMN "opening_announced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "members_only_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "duels" ADD COLUMN "ladder" "duel_ladder" DEFAULT 'matchmaking' NOT NULL;--> statement-breakpoint
ALTER TABLE "player_duel_stats" ADD COLUMN "friend_rating" integer DEFAULT 1000 NOT NULL;--> statement-breakpoint
ALTER TABLE "player_duel_stats" ADD COLUMN "friend_peak_rating" integer DEFAULT 1000 NOT NULL;--> statement-breakpoint
ALTER TABLE "player_duel_stats" ADD COLUMN "friend_played" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "player_duel_stats" ADD COLUMN "friend_wins" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "player_duel_stats" ADD COLUMN "friend_losses" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "player_duel_stats" ADD COLUMN "friend_draws" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Ranked duels between friends that are still open settle into the friends' rating. In a matched
-- duel both players are seated as it is created; a friend takes the second seat later, or not yet.
UPDATE "duels" AS d SET "ladder" = 'friends'
WHERE d."is_ranked" AND d."settled_at" IS NULL AND (
  d."status" = 'lobby' OR EXISTS (
    SELECT 1 FROM "duel_participants" AS p
    WHERE p."duel_id" = d."id" AND p."joined_at" > d."created_at"
  )
);
