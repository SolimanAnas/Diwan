CREATE TABLE "duel_seasons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name_ar" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "duel_seasons_slug_unique" UNIQUE("slug"),
	CONSTRAINT "duel_seasons_status_known" CHECK ("duel_seasons"."status" IN ('upcoming', 'active', 'ended'))
);
--> statement-breakpoint
CREATE TABLE "player_duel_stats" (
	"user_id" text PRIMARY KEY NOT NULL,
	"rating" integer DEFAULT 1000 NOT NULL,
	"peak_rating" integer DEFAULT 1000 NOT NULL,
	"ranked_played" integer DEFAULT 0 NOT NULL,
	"xp" integer DEFAULT 0 NOT NULL,
	"wins" integer DEFAULT 0 NOT NULL,
	"losses" integer DEFAULT 0 NOT NULL,
	"draws" integer DEFAULT 0 NOT NULL,
	"current_streak" integer DEFAULT 0 NOT NULL,
	"best_streak" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "season_standings" (
	"season_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"rating" integer DEFAULT 1000 NOT NULL,
	"peak_rating" integer DEFAULT 1000 NOT NULL,
	"ranked_played" integer DEFAULT 0 NOT NULL,
	"xp" integer DEFAULT 0 NOT NULL,
	"wins" integer DEFAULT 0 NOT NULL,
	"losses" integer DEFAULT 0 NOT NULL,
	"draws" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "season_standings_season_id_user_id_pk" PRIMARY KEY("season_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "duel_participants" ADD COLUMN "rating_before" integer;--> statement-breakpoint
ALTER TABLE "duel_participants" ADD COLUMN "rating_after" integer;--> statement-breakpoint
ALTER TABLE "duel_participants" ADD COLUMN "rating_delta" integer;--> statement-breakpoint
ALTER TABLE "duel_participants" ADD COLUMN "xp_earned" integer;--> statement-breakpoint
ALTER TABLE "duels" ADD COLUMN "is_ranked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "duels" ADD COLUMN "season_id" uuid;--> statement-breakpoint
ALTER TABLE "duels" ADD COLUMN "settled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "player_duel_stats" ADD CONSTRAINT "player_duel_stats_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_standings" ADD CONSTRAINT "season_standings_season_id_duel_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."duel_seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_standings" ADD CONSTRAINT "season_standings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "player_duel_stats_rating_idx" ON "player_duel_stats" USING btree ("rating");--> statement-breakpoint
CREATE INDEX "season_standings_leaderboard_idx" ON "season_standings" USING btree ("season_id","rating");--> statement-breakpoint
ALTER TABLE "duels" ADD CONSTRAINT "duels_season_id_duel_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."duel_seasons"("id") ON DELETE set null ON UPDATE no action;