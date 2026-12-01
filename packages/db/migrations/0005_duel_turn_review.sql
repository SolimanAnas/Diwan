ALTER TABLE "duel_turns" ADD COLUMN "text_source" text;--> statement-breakpoint
ALTER TABLE "duel_turns" ADD COLUMN "review_outcome" text;--> statement-breakpoint
ALTER TABLE "duel_turns" ADD CONSTRAINT "duel_turns_text_source_known" CHECK ("duel_turns"."text_source" IS NULL OR "duel_turns"."text_source" IN ('speech', 'corrected', 'typed', 'library'));--> statement-breakpoint
ALTER TABLE "duel_turns" ADD CONSTRAINT "duel_turns_review_outcome_known" CHECK ("duel_turns"."review_outcome" IS NULL OR "duel_turns"."review_outcome" IN ('accepted', 'challenged', 'expired', 'library_bot'));--> statement-breakpoint
-- Turns recorded before this rule could name a corpus verse without counting.
UPDATE "duel_turns" SET "verse_id" = NULL WHERE "verdict" <> 'valid';--> statement-breakpoint
ALTER TABLE "duel_turns" ADD CONSTRAINT "duel_turns_verse_only_when_valid" CHECK ("duel_turns"."verse_id" IS NULL OR "duel_turns"."verdict" = 'valid');--> statement-breakpoint
ALTER TABLE "duel_turns" ADD CONSTRAINT "duel_turns_typed_text_reviewed" CHECK ("duel_turns"."verdict" <> 'valid' OR "duel_turns"."text_source" IS NULL OR "duel_turns"."text_source" IN ('speech', 'library') OR coalesce("duel_turns"."review_outcome", '') IN ('accepted', 'expired', 'library_bot'));