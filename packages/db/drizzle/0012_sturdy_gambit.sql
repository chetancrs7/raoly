ALTER TABLE "tasks" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "tasks_position_idx" ON "tasks" USING btree ("project_id","status","position");