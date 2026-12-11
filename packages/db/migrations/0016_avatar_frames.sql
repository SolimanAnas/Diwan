ALTER TYPE "public"."notification_kind" ADD VALUE 'frame';--> statement-breakpoint
CREATE TABLE "user_frames" (
	"user_id" text NOT NULL,
	"frame_key" text NOT NULL,
	"granted_by" text,
	"earned_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_frames_user_id_frame_key_pk" PRIMARY KEY("user_id","frame_key")
);
--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "frame_key" text;--> statement-breakpoint
ALTER TABLE "user_frames" ADD CONSTRAINT "user_frames_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_frames" ADD CONSTRAINT "user_frames_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;