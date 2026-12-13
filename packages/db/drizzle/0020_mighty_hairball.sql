CREATE TABLE "user_preferences" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"timezone" text,
	"digest_enabled" boolean DEFAULT true NOT NULL,
	"digest_day" integer DEFAULT 7 NOT NULL,
	"digest_hour" integer DEFAULT 18 NOT NULL,
	"task_reminders_enabled" boolean DEFAULT true NOT NULL,
	"idle_detection_enabled" boolean DEFAULT true NOT NULL,
	"idle_detection_threshold_minutes" integer DEFAULT 15 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Carry each user's digest switch over from notification_settings (dropped
-- in the next migration). Everything else takes the defaults, which match
-- the behaviour before: Sundays 18:00, in the browser's zone.
INSERT INTO "user_preferences" ("user_id", "digest_enabled", "created_at", "updated_at")
SELECT "user_id", "weekly_digest", "updated_at", "updated_at" FROM "notification_settings"
ON CONFLICT ("user_id") DO NOTHING;
