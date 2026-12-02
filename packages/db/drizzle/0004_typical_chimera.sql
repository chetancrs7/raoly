CREATE TABLE "google_calendars" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"calendar_id" text NOT NULL,
	"summary" text NOT NULL,
	"description" text,
	"background_color" text,
	"foreground_color" text,
	"is_primary" boolean DEFAULT false NOT NULL,
	"selected" boolean DEFAULT true NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- Rows so far carry the placeholder calendar_id 'primary'; the mirror is
-- refilled with real calendar ids on the next sync.
DELETE FROM "google_calendar_events";--> statement-breakpoint
DROP INDEX "gcal_events_user_event_unique";--> statement-breakpoint
ALTER TABLE "google_calendar_events" ADD COLUMN "hangout_link" text;--> statement-breakpoint
ALTER TABLE "google_calendars" ADD CONSTRAINT "google_calendars_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "google_calendars_user_calendar_unique" ON "google_calendars" USING btree ("user_id","calendar_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gcal_events_user_calendar_event_unique" ON "google_calendar_events" USING btree ("user_id","calendar_id","google_event_id");