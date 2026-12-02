CREATE TABLE "google_calendar_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"google_event_id" text NOT NULL,
	"calendar_id" text DEFAULT 'primary' NOT NULL,
	"summary" text NOT NULL,
	"description" text,
	"location" text,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"is_all_day" boolean DEFAULT false NOT NULL,
	"status" text NOT NULL,
	"html_link" text,
	"attendees" jsonb,
	"recurring_event_id" text,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "google_calendar_events" ADD CONSTRAINT "google_calendar_events_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "gcal_events_user_event_unique" ON "google_calendar_events" USING btree ("user_id","google_event_id");--> statement-breakpoint
CREATE INDEX "gcal_events_user_starts_idx" ON "google_calendar_events" USING btree ("user_id","starts_at");--> statement-breakpoint
CREATE INDEX "gcal_events_status_idx" ON "google_calendar_events" USING btree ("status");