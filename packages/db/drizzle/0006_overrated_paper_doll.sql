CREATE TABLE "meeting_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"calendar_id" text NOT NULL,
	"event_id" text NOT NULL,
	"event_title" text NOT NULL,
	"event_start_at" timestamp with time zone NOT NULL,
	"attendees_snapshot" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "meeting_notes" ADD CONSTRAINT "meeting_notes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_notes_user_event_unique" ON "meeting_notes" USING btree ("user_id","calendar_id","event_id");--> statement-breakpoint
CREATE INDEX "meeting_notes_user_start_idx" ON "meeting_notes" USING btree ("user_id","event_start_at");