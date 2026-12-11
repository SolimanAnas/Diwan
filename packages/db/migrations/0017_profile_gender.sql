CREATE TYPE "public"."duel_opponent_gender" AS ENUM('any', 'male', 'female');--> statement-breakpoint
CREATE TYPE "public"."gender" AS ENUM('male', 'female');--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "gender" "gender";--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "duel_opponent_gender" "duel_opponent_gender" DEFAULT 'any' NOT NULL;