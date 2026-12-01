CREATE TYPE "public"."attribution_confidence" AS ENUM('established', 'attributed', 'disputed', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."audio_purpose" AS ENUM('duel_turn', 'post', 'reply', 'evaluation');--> statement-breakpoint
CREATE TYPE "public"."audio_status" AS ENUM('pending_upload', 'uploaded', 'processing', 'ready', 'failed', 'deleted');--> statement-breakpoint
CREATE TYPE "public"."audio_visibility" AS ENUM('private', 'public');--> statement-breakpoint
CREATE TYPE "public"."consent_kind" AS ENUM('audio_recording', 'audio_public_sharing', 'audio_evaluation');--> statement-breakpoint
CREATE TYPE "public"."content_visibility" AS ENUM('public', 'followers');--> statement-breakpoint
CREATE TYPE "public"."duel_mode" AS ENUM('last_letter', 'same_letter');--> statement-breakpoint
CREATE TYPE "public"."duel_status" AS ENUM('lobby', 'active', 'finished', 'abandoned', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."duel_visibility" AS ENUM('private', 'public');--> statement-breakpoint
CREATE TYPE "public"."moderation_action_kind" AS ENUM('hide', 'restore', 'remove', 'warn', 'suspend', 'unsuspend', 'correct_attribution');--> statement-breakpoint
CREATE TYPE "public"."moderation_state" AS ENUM('visible', 'hidden', 'removed');--> statement-breakpoint
CREATE TYPE "public"."participant_kind" AS ENUM('human', 'library_bot');--> statement-breakpoint
CREATE TYPE "public"."participant_result" AS ENUM('won', 'lost', 'draw', 'abandoned');--> statement-breakpoint
CREATE TYPE "public"."poem_completeness" AS ENUM('complete', 'excerpt');--> statement-breakpoint
CREATE TYPE "public"."poem_form" AS ENUM('classical', 'tafila', 'other');--> statement-breakpoint
CREATE TYPE "public"."post_attribution" AS ENUM('verified', 'likely', 'unverified', 'original');--> statement-breakpoint
CREATE TYPE "public"."post_kind" AS ENUM('verse', 'poem', 'original', 'thought', 'recitation');--> statement-breakpoint
CREATE TYPE "public"."reaction_kind" AS ENUM('like');--> statement-breakpoint
CREATE TYPE "public"."recognition_decision" AS ENUM('verified', 'likely', 'no_match', 'failed');--> statement-breakpoint
CREATE TYPE "public"."report_reason" AS ENUM('harassment', 'spam', 'copyright', 'wrong_attribution', 'inappropriate', 'other');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('open', 'reviewing', 'resolved', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."report_target" AS ENUM('post', 'profile', 'verse', 'poem', 'duel', 'audio');--> statement-breakpoint
CREATE TYPE "public"."rights_status" AS ENUM('public_domain', 'licensed', 'user_original', 'unknown', 'takedown');--> statement-breakpoint
CREATE TYPE "public"."source_kind" AS ENUM('print_edition', 'manuscript', 'digital_reference', 'license_agreement');--> statement-breakpoint
CREATE TYPE "public"."takedown_status" AS ENUM('received', 'reviewing', 'actioned', 'rejected', 'counter_noticed');--> statement-breakpoint
CREATE TYPE "public"."text_origin" AS ENUM('source_transcription', 'editorial_transcription');--> statement-breakpoint
CREATE TYPE "public"."transcript_source" AS ENUM('asr', 'user_correction');--> statement-breakpoint
CREATE TYPE "public"."turn_verdict" AS ENUM('pending', 'valid', 'invalid', 'disputed', 'accepted_unverified', 'timed_out', 'passed');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('user', 'moderator', 'admin');--> statement-breakpoint
CREATE TYPE "public"."verification_status" AS ENUM('unreviewed', 'verified', 'needs_correction', 'rejected');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "rate_limits_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"role" "user_role" DEFAULT 'user' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "eras" (
	"slug" text PRIMARY KEY NOT NULL,
	"name_ar" text NOT NULL,
	"sort_order" smallint NOT NULL,
	"start_year_ce" smallint,
	"end_year_ce" smallint,
	CONSTRAINT "eras_nameAr_unique" UNIQUE("name_ar"),
	CONSTRAINT "eras_sortOrder_unique" UNIQUE("sort_order")
);
--> statement-breakpoint
CREATE TABLE "meters" (
	"slug" text PRIMARY KEY NOT NULL,
	"name_ar" text NOT NULL,
	"sort_order" smallint NOT NULL,
	"pattern" text,
	CONSTRAINT "meters_nameAr_unique" UNIQUE("name_ar"),
	CONSTRAINT "meters_sortOrder_unique" UNIQUE("sort_order")
);
--> statement-breakpoint
CREATE TABLE "poem_themes" (
	"poem_id" uuid NOT NULL,
	"theme_slug" text NOT NULL,
	CONSTRAINT "poem_themes_poem_id_theme_slug_pk" PRIMARY KEY("poem_id","theme_slug")
);
--> statement-breakpoint
CREATE TABLE "poems" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"import_key" text,
	"poet_id" uuid,
	"title_ar" text,
	"title_norm" text,
	"form" "poem_form" DEFAULT 'classical' NOT NULL,
	"meter_slug" text,
	"rhyme_letter" text,
	"completeness" "poem_completeness" DEFAULT 'excerpt' NOT NULL,
	"source_id" uuid NOT NULL,
	"source_locator" text,
	"text_origin" text_origin NOT NULL,
	"rights_status" "rights_status" NOT NULL,
	"rights_note" text,
	"attribution_confidence" "attribution_confidence" NOT NULL,
	"verification_status" "verification_status" DEFAULT 'unreviewed' NOT NULL,
	"verified_at" timestamp with time zone,
	"verification_note" text,
	"editorial_note" text,
	"is_published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "poems_importKey_unique" UNIQUE("import_key"),
	CONSTRAINT "poems_published_rights" CHECK (NOT "poems"."is_published" OR "poems"."rights_status" IN ('public_domain', 'licensed')),
	CONSTRAINT "poems_verified_has_date" CHECK ("poems"."verification_status" <> 'verified' OR "poems"."verified_at" IS NOT NULL),
	CONSTRAINT "poems_unknown_poet_attribution" CHECK ("poems"."poet_id" IS NOT NULL OR "poems"."attribution_confidence" = 'unknown'),
	CONSTRAINT "poems_rhyme_letter_single" CHECK (char_length("poems"."rhyme_letter") = 1)
);
--> statement-breakpoint
CREATE TABLE "poets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"import_key" text,
	"slug" text NOT NULL,
	"name_ar" text NOT NULL,
	"full_name_ar" text,
	"name_norm" text NOT NULL,
	"era_slug" text,
	"birth_year_ce" smallint,
	"death_year_ce" smallint,
	"birth_year_ah" smallint,
	"death_year_ah" smallint,
	"bio_ar" text,
	"bio_source_id" uuid,
	"verification_status" "verification_status" DEFAULT 'unreviewed' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "poets_importKey_unique" UNIQUE("import_key"),
	CONSTRAINT "poets_slug_unique" UNIQUE("slug"),
	CONSTRAINT "poets_bio_has_source" CHECK ("poets"."bio_ar" IS NULL OR "poets"."bio_source_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"import_key" text,
	"kind" "source_kind" NOT NULL,
	"title" text NOT NULL,
	"author_or_editor" text,
	"publisher" text,
	"published_year" text,
	"edition" text,
	"url" text,
	"revision" text,
	"accessed_on" text,
	"license" text,
	"rights_status" "rights_status" NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sources_importKey_unique" UNIQUE("import_key")
);
--> statement-breakpoint
CREATE TABLE "themes" (
	"slug" text PRIMARY KEY NOT NULL,
	"name_ar" text NOT NULL,
	"sort_order" smallint NOT NULL,
	CONSTRAINT "themes_nameAr_unique" UNIQUE("name_ar"),
	CONSTRAINT "themes_sortOrder_unique" UNIQUE("sort_order")
);
--> statement-breakpoint
CREATE TABLE "verse_variants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"verse_id" uuid NOT NULL,
	"sadr" text NOT NULL,
	"ajuz" text,
	"text_norm" text NOT NULL,
	"source_id" uuid NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"poem_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"source_line" smallint,
	"sadr" text NOT NULL,
	"ajuz" text,
	"sadr_norm" text NOT NULL,
	"ajuz_norm" text,
	"text_norm" text NOT NULL,
	"phonetic_key" text NOT NULL,
	"first_letter" text NOT NULL,
	"rhyme_letter" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "verses_position_positive" CHECK ("verses"."position" >= 1),
	CONSTRAINT "verses_first_letter_single" CHECK (char_length("verses"."first_letter") = 1),
	CONSTRAINT "verses_rhyme_letter_single" CHECK (char_length("verses"."rhyme_letter") = 1),
	CONSTRAINT "verses_ajuz_norm_consistent" CHECK (("verses"."ajuz" IS NULL) = ("verses"."ajuz_norm" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "blocks" (
	"blocker_id" text NOT NULL,
	"blocked_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "blocks_blocker_id_blocked_id_pk" PRIMARY KEY("blocker_id","blocked_id"),
	CONSTRAINT "blocks_not_self" CHECK ("blocks"."blocker_id" <> "blocks"."blocked_id")
);
--> statement-breakpoint
CREATE TABLE "consents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"kind" "consent_kind" NOT NULL,
	"policy_version" text NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "consents_revoked_after_granted" CHECK ("consents"."revoked_at" IS NULL OR "consents"."revoked_at" >= "consents"."granted_at")
);
--> statement-breakpoint
CREATE TABLE "follows" (
	"follower_id" text NOT NULL,
	"followee_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "follows_follower_id_followee_id_pk" PRIMARY KEY("follower_id","followee_id"),
	CONSTRAINT "follows_not_self" CHECK ("follows"."follower_id" <> "follows"."followee_id")
);
--> statement-breakpoint
CREATE TABLE "profile_favorite_poets" (
	"user_id" text NOT NULL,
	"poet_id" uuid NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "profile_favorite_poets_user_id_poet_id_pk" PRIMARY KEY("user_id","poet_id")
);
--> statement-breakpoint
CREATE TABLE "profile_interests" (
	"user_id" text NOT NULL,
	"theme_slug" text NOT NULL,
	CONSTRAINT "profile_interests_user_id_theme_slug_pk" PRIMARY KEY("user_id","theme_slug")
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"handle" text NOT NULL,
	"display_name" text NOT NULL,
	"bio" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profiles_handle_format" CHECK ("profiles"."handle" ~ '^[a-z0-9_]{3,20}$'),
	CONSTRAINT "profiles_display_name_length" CHECK (char_length(btrim("profiles"."display_name")) BETWEEN 1 AND 50),
	CONSTRAINT "profiles_bio_length" CHECK ("profiles"."bio" IS NULL OR char_length("profiles"."bio") <= 280)
);
--> statement-breakpoint
CREATE TABLE "audio_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"purpose" "audio_purpose" NOT NULL,
	"storage_key" text NOT NULL,
	"mime_type" text NOT NULL,
	"byte_size" integer,
	"duration_ms" integer,
	"status" "audio_status" DEFAULT 'pending_upload' NOT NULL,
	"visibility" "audio_visibility" DEFAULT 'private' NOT NULL,
	"consent_id" uuid NOT NULL,
	"delete_after" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audio_assets_storageKey_unique" UNIQUE("storage_key"),
	CONSTRAINT "audio_assets_size_positive" CHECK ("audio_assets"."byte_size" IS NULL OR "audio_assets"."byte_size" > 0),
	CONSTRAINT "audio_assets_duration_positive" CHECK ("audio_assets"."duration_ms" IS NULL OR "audio_assets"."duration_ms" > 0)
);
--> statement-breakpoint
CREATE TABLE "recognition_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transcript_id" uuid NOT NULL,
	"matcher_version" text NOT NULL,
	"decision" "recognition_decision" NOT NULL,
	"confidence" real NOT NULL,
	"best_verse_id" uuid,
	"candidates" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recognition_results_confidence_range" CHECK ("recognition_results"."confidence" >= 0 AND "recognition_results"."confidence" <= 1),
	CONSTRAINT "recognition_results_match_has_verse" CHECK ("recognition_results"."decision" NOT IN ('verified', 'likely') OR "recognition_results"."best_verse_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "transcripts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"audio_asset_id" uuid NOT NULL,
	"source" "transcript_source" NOT NULL,
	"provider" text,
	"provider_model" text,
	"text" text NOT NULL,
	"text_norm" text NOT NULL,
	"confidence" real,
	"latency_ms" integer,
	"raw" jsonb,
	"corrects_id" uuid,
	"is_mock" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transcripts_confidence_range" CHECK ("transcripts"."confidence" IS NULL OR ("transcripts"."confidence" >= 0 AND "transcripts"."confidence" <= 1)),
	CONSTRAINT "transcripts_provider_for_asr" CHECK ("transcripts"."source" <> 'asr' OR "transcripts"."provider" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "post_reactions" (
	"post_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"kind" "reaction_kind" DEFAULT 'like' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "post_reactions_post_id_user_id_kind_pk" PRIMARY KEY("post_id","user_id","kind")
);
--> statement-breakpoint
CREATE TABLE "posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"author_id" text NOT NULL,
	"kind" "post_kind" NOT NULL,
	"body" text,
	"verse_id" uuid,
	"poem_id" uuid,
	"audio_asset_id" uuid,
	"claimed_poet" text,
	"attribution" "post_attribution" NOT NULL,
	"reply_to_id" uuid,
	"thread_root_id" uuid,
	"visibility" "content_visibility" DEFAULT 'public' NOT NULL,
	"moderation_state" "moderation_state" DEFAULT 'visible' NOT NULL,
	"edited_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "posts_body_length" CHECK ("posts"."body" IS NULL OR char_length("posts"."body") <= 4000),
	CONSTRAINT "posts_own_writing_is_original" CHECK ("posts"."kind" NOT IN ('original', 'thought') OR "posts"."attribution" = 'original'),
	CONSTRAINT "posts_original_label_kinds" CHECK ("posts"."attribution" <> 'original' OR "posts"."kind" IN ('original', 'thought', 'recitation')),
	CONSTRAINT "posts_verified_needs_corpus_link" CHECK ("posts"."attribution" <> 'verified' OR "posts"."verse_id" IS NOT NULL OR "posts"."poem_id" IS NOT NULL),
	CONSTRAINT "posts_recitation_has_audio" CHECK ("posts"."kind" <> 'recitation' OR "posts"."audio_asset_id" IS NOT NULL),
	CONSTRAINT "posts_has_content" CHECK ("posts"."body" IS NOT NULL OR "posts"."verse_id" IS NOT NULL OR "posts"."audio_asset_id" IS NOT NULL),
	CONSTRAINT "posts_not_reply_to_self" CHECK ("posts"."reply_to_id" IS NULL OR "posts"."reply_to_id" <> "posts"."id")
);
--> statement-breakpoint
CREATE TABLE "saved_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"post_id" uuid,
	"verse_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "saved_items_exactly_one_target" CHECK (num_nonnulls("saved_items"."post_id", "saved_items"."verse_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "duel_events" (
	"duel_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"actor_participant_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "duel_events_duel_id_seq_pk" PRIMARY KEY("duel_id","seq"),
	CONSTRAINT "duel_events_seq_positive" CHECK ("duel_events"."seq" >= 1)
);
--> statement-breakpoint
CREATE TABLE "duel_participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"duel_id" uuid NOT NULL,
	"user_id" text,
	"kind" "participant_kind" NOT NULL,
	"seat" smallint NOT NULL,
	"strikes" smallint DEFAULT 0 NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"result" "participant_result",
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"left_at" timestamp with time zone,
	CONSTRAINT "duel_participants_bot_has_no_user" CHECK ("duel_participants"."kind" <> 'library_bot' OR "duel_participants"."user_id" IS NULL),
	CONSTRAINT "duel_participants_strikes_nonnegative" CHECK ("duel_participants"."strikes" >= 0)
);
--> statement-breakpoint
CREATE TABLE "duel_turns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"duel_id" uuid NOT NULL,
	"turn_number" integer NOT NULL,
	"participant_id" uuid NOT NULL,
	"required_letter" text,
	"audio_asset_id" uuid,
	"transcript_id" uuid,
	"recognition_id" uuid,
	"verse_id" uuid,
	"submitted_text" text,
	"verdict" "turn_verdict" DEFAULT 'pending' NOT NULL,
	"verdict_reason" text,
	"deadline_at" timestamp with time zone NOT NULL,
	"submitted_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "duel_turns_number_positive" CHECK ("duel_turns"."turn_number" >= 1),
	CONSTRAINT "duel_turns_required_letter_single" CHECK ("duel_turns"."required_letter" IS NULL OR char_length("duel_turns"."required_letter") = 1)
);
--> statement-breakpoint
CREATE TABLE "duels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mode" "duel_mode" NOT NULL,
	"rules" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"visibility" "duel_visibility" DEFAULT 'private' NOT NULL,
	"invite_code" text,
	"status" "duel_status" DEFAULT 'lobby' NOT NULL,
	"created_by" text NOT NULL,
	"engine_version" text NOT NULL,
	"state" jsonb,
	"last_event_seq" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "duels_inviteCode_unique" UNIQUE("invite_code"),
	CONSTRAINT "duels_private_has_invite" CHECK ("duels"."visibility" <> 'private' OR "duels"."invite_code" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"actor_id" text,
	"action" text NOT NULL,
	"target_type" text,
	"target_id" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "moderation_actions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"moderator_id" text,
	"target_type" "report_target" NOT NULL,
	"target_id" text NOT NULL,
	"action" "moderation_action_kind" NOT NULL,
	"reason" text NOT NULL,
	"report_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter_id" text,
	"target_type" "report_target" NOT NULL,
	"target_id" text NOT NULL,
	"reason" "report_reason" NOT NULL,
	"details" text,
	"status" "report_status" DEFAULT 'open' NOT NULL,
	"resolved_by" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reports_details_length" CHECK ("reports"."details" IS NULL OR char_length("reports"."details") <= 2000)
);
--> statement-breakpoint
CREATE TABLE "takedown_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"claimant_name" text NOT NULL,
	"claimant_email" text NOT NULL,
	"claimant_relationship" text NOT NULL,
	"work_description" text NOT NULL,
	"target_urls" text[] NOT NULL,
	"good_faith_statement" boolean NOT NULL,
	"status" "takedown_status" DEFAULT 'received' NOT NULL,
	"notes" text,
	"handled_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "takedown_requests_good_faith" CHECK ("takedown_requests"."good_faith_statement"),
	CONSTRAINT "takedown_requests_has_targets" CHECK (cardinality("takedown_requests"."target_urls") >= 1)
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poem_themes" ADD CONSTRAINT "poem_themes_poem_id_poems_id_fk" FOREIGN KEY ("poem_id") REFERENCES "public"."poems"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poem_themes" ADD CONSTRAINT "poem_themes_theme_slug_themes_slug_fk" FOREIGN KEY ("theme_slug") REFERENCES "public"."themes"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poems" ADD CONSTRAINT "poems_poet_id_poets_id_fk" FOREIGN KEY ("poet_id") REFERENCES "public"."poets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poems" ADD CONSTRAINT "poems_meter_slug_meters_slug_fk" FOREIGN KEY ("meter_slug") REFERENCES "public"."meters"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poems" ADD CONSTRAINT "poems_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poets" ADD CONSTRAINT "poets_era_slug_eras_slug_fk" FOREIGN KEY ("era_slug") REFERENCES "public"."eras"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poets" ADD CONSTRAINT "poets_bio_source_id_sources_id_fk" FOREIGN KEY ("bio_source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verse_variants" ADD CONSTRAINT "verse_variants_verse_id_verses_id_fk" FOREIGN KEY ("verse_id") REFERENCES "public"."verses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verse_variants" ADD CONSTRAINT "verse_variants_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verses" ADD CONSTRAINT "verses_poem_id_poems_id_fk" FOREIGN KEY ("poem_id") REFERENCES "public"."poems"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocker_id_users_id_fk" FOREIGN KEY ("blocker_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocked_id_users_id_fk" FOREIGN KEY ("blocked_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "follows" ADD CONSTRAINT "follows_follower_id_users_id_fk" FOREIGN KEY ("follower_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "follows" ADD CONSTRAINT "follows_followee_id_users_id_fk" FOREIGN KEY ("followee_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_favorite_poets" ADD CONSTRAINT "profile_favorite_poets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_favorite_poets" ADD CONSTRAINT "profile_favorite_poets_poet_id_poets_id_fk" FOREIGN KEY ("poet_id") REFERENCES "public"."poets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_interests" ADD CONSTRAINT "profile_interests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_interests" ADD CONSTRAINT "profile_interests_theme_slug_themes_slug_fk" FOREIGN KEY ("theme_slug") REFERENCES "public"."themes"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audio_assets" ADD CONSTRAINT "audio_assets_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audio_assets" ADD CONSTRAINT "audio_assets_consent_id_consents_id_fk" FOREIGN KEY ("consent_id") REFERENCES "public"."consents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recognition_results" ADD CONSTRAINT "recognition_results_transcript_id_transcripts_id_fk" FOREIGN KEY ("transcript_id") REFERENCES "public"."transcripts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recognition_results" ADD CONSTRAINT "recognition_results_best_verse_id_verses_id_fk" FOREIGN KEY ("best_verse_id") REFERENCES "public"."verses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transcripts" ADD CONSTRAINT "transcripts_audio_asset_id_audio_assets_id_fk" FOREIGN KEY ("audio_asset_id") REFERENCES "public"."audio_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transcripts" ADD CONSTRAINT "transcripts_corrects_id_transcripts_id_fk" FOREIGN KEY ("corrects_id") REFERENCES "public"."transcripts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_reactions" ADD CONSTRAINT "post_reactions_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_reactions" ADD CONSTRAINT "post_reactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_verse_id_verses_id_fk" FOREIGN KEY ("verse_id") REFERENCES "public"."verses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_poem_id_poems_id_fk" FOREIGN KEY ("poem_id") REFERENCES "public"."poems"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_audio_asset_id_audio_assets_id_fk" FOREIGN KEY ("audio_asset_id") REFERENCES "public"."audio_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_reply_to_id_posts_id_fk" FOREIGN KEY ("reply_to_id") REFERENCES "public"."posts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_thread_root_id_posts_id_fk" FOREIGN KEY ("thread_root_id") REFERENCES "public"."posts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_items" ADD CONSTRAINT "saved_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_items" ADD CONSTRAINT "saved_items_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_items" ADD CONSTRAINT "saved_items_verse_id_verses_id_fk" FOREIGN KEY ("verse_id") REFERENCES "public"."verses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "duel_events" ADD CONSTRAINT "duel_events_duel_id_duels_id_fk" FOREIGN KEY ("duel_id") REFERENCES "public"."duels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "duel_events" ADD CONSTRAINT "duel_events_actor_participant_id_duel_participants_id_fk" FOREIGN KEY ("actor_participant_id") REFERENCES "public"."duel_participants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "duel_participants" ADD CONSTRAINT "duel_participants_duel_id_duels_id_fk" FOREIGN KEY ("duel_id") REFERENCES "public"."duels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "duel_participants" ADD CONSTRAINT "duel_participants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "duel_turns" ADD CONSTRAINT "duel_turns_duel_id_duels_id_fk" FOREIGN KEY ("duel_id") REFERENCES "public"."duels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "duel_turns" ADD CONSTRAINT "duel_turns_participant_id_duel_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."duel_participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "duel_turns" ADD CONSTRAINT "duel_turns_audio_asset_id_audio_assets_id_fk" FOREIGN KEY ("audio_asset_id") REFERENCES "public"."audio_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "duel_turns" ADD CONSTRAINT "duel_turns_transcript_id_transcripts_id_fk" FOREIGN KEY ("transcript_id") REFERENCES "public"."transcripts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "duel_turns" ADD CONSTRAINT "duel_turns_recognition_id_recognition_results_id_fk" FOREIGN KEY ("recognition_id") REFERENCES "public"."recognition_results"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "duel_turns" ADD CONSTRAINT "duel_turns_verse_id_verses_id_fk" FOREIGN KEY ("verse_id") REFERENCES "public"."verses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "duels" ADD CONSTRAINT "duels_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_moderator_id_users_id_fk" FOREIGN KEY ("moderator_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "takedown_requests" ADD CONSTRAINT "takedown_requests_handled_by_users_id_fk" FOREIGN KEY ("handled_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accounts_user_id_idx" ON "accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verifications_identifier_idx" ON "verifications" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "poems_poet_idx" ON "poems" USING btree ("poet_id");--> statement-breakpoint
CREATE INDEX "poems_meter_idx" ON "poems" USING btree ("meter_slug");--> statement-breakpoint
CREATE INDEX "poems_rhyme_letter_idx" ON "poems" USING btree ("rhyme_letter");--> statement-breakpoint
CREATE INDEX "poems_title_norm_trgm_idx" ON "poems" USING gin ("title_norm" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "poets_name_norm_trgm_idx" ON "poets" USING gin ("name_norm" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "poets_era_idx" ON "poets" USING btree ("era_slug");--> statement-breakpoint
CREATE INDEX "verse_variants_verse_idx" ON "verse_variants" USING btree ("verse_id");--> statement-breakpoint
CREATE INDEX "verse_variants_text_norm_trgm_idx" ON "verse_variants" USING gin ("text_norm" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "verses_poem_position_idx" ON "verses" USING btree ("poem_id","position");--> statement-breakpoint
CREATE INDEX "verses_text_norm_trgm_idx" ON "verses" USING gin ("text_norm" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "verses_phonetic_trgm_idx" ON "verses" USING gin ("phonetic_key" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "verses_first_letter_idx" ON "verses" USING btree ("first_letter");--> statement-breakpoint
CREATE INDEX "verses_rhyme_letter_idx" ON "verses" USING btree ("rhyme_letter");--> statement-breakpoint
CREATE INDEX "blocks_blocked_idx" ON "blocks" USING btree ("blocked_id");--> statement-breakpoint
CREATE INDEX "consents_user_kind_idx" ON "consents" USING btree ("user_id","kind");--> statement-breakpoint
CREATE INDEX "follows_followee_idx" ON "follows" USING btree ("followee_id");--> statement-breakpoint
CREATE UNIQUE INDEX "profiles_handle_idx" ON "profiles" USING btree ("handle");--> statement-breakpoint
CREATE INDEX "audio_assets_owner_idx" ON "audio_assets" USING btree ("owner_id","created_at");--> statement-breakpoint
CREATE INDEX "audio_assets_retention_idx" ON "audio_assets" USING btree ("delete_after") WHERE "audio_assets"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "recognition_results_transcript_idx" ON "recognition_results" USING btree ("transcript_id");--> statement-breakpoint
CREATE INDEX "transcripts_audio_idx" ON "transcripts" USING btree ("audio_asset_id");--> statement-breakpoint
CREATE INDEX "post_reactions_user_idx" ON "post_reactions" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "posts_author_created_idx" ON "posts" USING btree ("author_id","created_at");--> statement-breakpoint
CREATE INDEX "posts_created_idx" ON "posts" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "posts_reply_to_idx" ON "posts" USING btree ("reply_to_id","created_at");--> statement-breakpoint
CREATE INDEX "posts_thread_root_idx" ON "posts" USING btree ("thread_root_id");--> statement-breakpoint
CREATE INDEX "posts_verse_idx" ON "posts" USING btree ("verse_id");--> statement-breakpoint
CREATE UNIQUE INDEX "saved_items_user_post_idx" ON "saved_items" USING btree ("user_id","post_id") WHERE "saved_items"."post_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "saved_items_user_verse_idx" ON "saved_items" USING btree ("user_id","verse_id") WHERE "saved_items"."verse_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "saved_items_user_created_idx" ON "saved_items" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "duel_participants_seat_idx" ON "duel_participants" USING btree ("duel_id","seat");--> statement-breakpoint
CREATE UNIQUE INDEX "duel_participants_user_idx" ON "duel_participants" USING btree ("duel_id","user_id") WHERE "duel_participants"."user_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "duel_participants_user_history_idx" ON "duel_participants" USING btree ("user_id","joined_at");--> statement-breakpoint
CREATE UNIQUE INDEX "duel_turns_number_idx" ON "duel_turns" USING btree ("duel_id","turn_number");--> statement-breakpoint
CREATE INDEX "duels_status_idx" ON "duels" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "duels_created_by_idx" ON "duels" USING btree ("created_by","created_at");--> statement-breakpoint
CREATE INDEX "audit_events_target_idx" ON "audit_events" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE INDEX "audit_events_actor_idx" ON "audit_events" USING btree ("actor_id","created_at");--> statement-breakpoint
CREATE INDEX "moderation_actions_target_idx" ON "moderation_actions" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE INDEX "reports_queue_idx" ON "reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "reports_target_idx" ON "reports" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE INDEX "takedown_requests_queue_idx" ON "takedown_requests" USING btree ("status","created_at");