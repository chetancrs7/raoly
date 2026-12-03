CREATE TABLE "project_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"drive_file_id" text NOT NULL,
	"name" text NOT NULL,
	"mime_type" text NOT NULL,
	"icon_link" text,
	"web_view_link" text,
	"thumbnail_link" text,
	"size_bytes" bigint,
	"modified_time" timestamp with time zone,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	"project_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "task_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"drive_file_id" text NOT NULL,
	"name" text NOT NULL,
	"mime_type" text NOT NULL,
	"icon_link" text,
	"web_view_link" text,
	"thumbnail_link" text,
	"size_bytes" bigint,
	"modified_time" timestamp with time zone,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	"task_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "project_files" ADD CONSTRAINT "project_files_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_files" ADD CONSTRAINT "task_files_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "project_files_unique" ON "project_files" USING btree ("project_id","drive_file_id");--> statement-breakpoint
CREATE INDEX "project_files_project_added_idx" ON "project_files" USING btree ("project_id","added_at");--> statement-breakpoint
CREATE UNIQUE INDEX "task_files_unique" ON "task_files" USING btree ("task_id","drive_file_id");--> statement-breakpoint
CREATE INDEX "task_files_task_added_idx" ON "task_files" USING btree ("task_id","added_at");