ALTER TABLE "google_calendar_events" ADD COLUMN "task_id" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "google_calendar_event_id" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "time_block_starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "time_block_ends_at" timestamp with time zone;