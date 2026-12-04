import { Injectable } from '@nestjs/common';
import {
  and,
  db,
  desc,
  eq,
  type ProjectFileRow,
  projectFiles,
  type TaskFileRow,
  taskFiles,
} from '@pm/db';
import type { DriveAttachment } from '@pm/shared';

/** What's copied from Drive when a file is attached. */
export interface DriveFileSnapshot {
  driveFileId: string;
  name: string;
  mimeType: string;
  iconLink: string | null;
  webViewLink: string | null;
  thumbnailLink: string | null;
  sizeBytes: number | null;
  modifiedTime: Date | null;
}

/**
 * `project_files` and `task_files`. Callers check the project or task is
 * the user's first; these take its id.
 */
@Injectable()
export class DriveAttachmentsRepository {
  async listForProject(projectId: string): Promise<DriveAttachment[]> {
    const rows = await db
      .select()
      .from(projectFiles)
      .where(eq(projectFiles.projectId, projectId))
      .orderBy(desc(projectFiles.addedAt));
    return rows.map(toAttachment);
  }

  async listForTask(taskId: string): Promise<DriveAttachment[]> {
    const rows = await db
      .select()
      .from(taskFiles)
      .where(eq(taskFiles.taskId, taskId))
      .orderBy(desc(taskFiles.addedAt));
    return rows.map(toAttachment);
  }

  /** Null if that file is already attached (the unique index decides, so races are safe). */
  async attachToProject(
    projectId: string,
    file: DriveFileSnapshot,
  ): Promise<DriveAttachment | null> {
    const rows = await db
      .insert(projectFiles)
      .values({ ...file, projectId })
      .onConflictDoNothing({ target: [projectFiles.projectId, projectFiles.driveFileId] })
      .returning();
    const row = rows.at(0);
    return row ? toAttachment(row) : null;
  }

  async attachToTask(taskId: string, file: DriveFileSnapshot): Promise<DriveAttachment | null> {
    const rows = await db
      .insert(taskFiles)
      .values({ ...file, taskId })
      .onConflictDoNothing({ target: [taskFiles.taskId, taskFiles.driveFileId] })
      .returning();
    const row = rows.at(0);
    return row ? toAttachment(row) : null;
  }

  /** The removed file's Drive id, or null if that attachment isn't on this project. */
  async detachFromProject(projectId: string, attachmentId: string): Promise<string | null> {
    const rows = await db
      .delete(projectFiles)
      .where(and(eq(projectFiles.id, attachmentId), eq(projectFiles.projectId, projectId)))
      .returning({ driveFileId: projectFiles.driveFileId });
    return rows.at(0)?.driveFileId ?? null;
  }

  /** The removed file's Drive id, or null if that attachment isn't on this task. */
  async detachFromTask(taskId: string, attachmentId: string): Promise<string | null> {
    const rows = await db
      .delete(taskFiles)
      .where(and(eq(taskFiles.id, attachmentId), eq(taskFiles.taskId, taskId)))
      .returning({ driveFileId: taskFiles.driveFileId });
    return rows.at(0)?.driveFileId ?? null;
  }
}

function toAttachment(r: ProjectFileRow | TaskFileRow): DriveAttachment {
  return {
    id: r.id,
    driveFileId: r.driveFileId,
    name: r.name,
    mimeType: r.mimeType,
    iconLink: r.iconLink,
    webViewLink: r.webViewLink,
    thumbnailLink: r.thumbnailLink,
    sizeBytes: r.sizeBytes,
    modifiedTime: r.modifiedTime?.toISOString() ?? null,
    addedAt: r.addedAt.toISOString(),
  };
}
