CREATE TABLE "drive_chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"file_index_id" uuid NOT NULL,
	"chunk_index" integer NOT NULL,
	"content" text NOT NULL,
	"embedding" vector(768) NOT NULL,
	"start_offset" integer NOT NULL,
	"end_offset" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "drive_files_indexed" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"drive_file_id" text NOT NULL,
	"name" text NOT NULL,
	"mime_type" text NOT NULL,
	"web_view_link" text,
	"last_modified_at" timestamp with time zone,
	"indexed_at" timestamp with time zone,
	"status" text DEFAULT 'pending' NOT NULL,
	"error" text,
	"chunk_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "drive_chunks" ADD CONSTRAINT "drive_chunks_file_index_id_drive_files_indexed_id_fk" FOREIGN KEY ("file_index_id") REFERENCES "public"."drive_files_indexed"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drive_files_indexed" ADD CONSTRAINT "drive_files_indexed_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "drive_chunks_file_chunk_unique" ON "drive_chunks" USING btree ("file_index_id","chunk_index");--> statement-breakpoint
CREATE INDEX "drive_chunks_file_index_id_idx" ON "drive_chunks" USING btree ("file_index_id");--> statement-breakpoint
CREATE UNIQUE INDEX "drive_files_indexed_user_file_unique" ON "drive_files_indexed" USING btree ("user_id","drive_file_id");--> statement-breakpoint
CREATE INDEX "drive_files_indexed_status_idx" ON "drive_files_indexed" USING btree ("status");--> statement-breakpoint
-- Cosine kNN over chunk embeddings. HNSW (not IVFFlat) works from the first
-- row, with no training pass; Drizzle cannot express it, so it is added here.
CREATE INDEX IF NOT EXISTS "drive_chunks_embedding_hnsw" ON "drive_chunks" USING hnsw ("embedding" vector_cosine_ops) WITH (m = 16, ef_construction = 64);
