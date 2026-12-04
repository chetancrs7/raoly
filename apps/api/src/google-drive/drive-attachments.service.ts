import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { type ApiError, DRIVE_FOLDER_MIME, type DriveAttachment } from '@pm/shared';

import { ProjectsService } from '../projects';
import { TasksService } from '../tasks';
import { DriveAttachmentEvents } from './drive-attachment.events';
import { DriveAttachmentsRepository, type DriveFileSnapshot } from './drive-attachments.repository';
import { GoogleDriveService } from './google-drive.service';

export type AttachmentParent = 'project' | 'task';

const conflict = (message: string) =>
  new ConflictException({ error: { code: 'CONFLICT', message } } satisfies ApiError);

/**
 * Linking Drive files to projects and tasks. Every call first checks the
 * project or task is yours (404 otherwise). Listing and removing need no
 * Google; attaching reads the file's current metadata from Drive (fresher
 * than whatever the picker showed, and a check that the id is a real file
 * you can open) and keeps a snapshot of it.
 */
@Injectable()
export class DriveAttachmentsService {
  constructor(
    private readonly drive: GoogleDriveService,
    private readonly repo: DriveAttachmentsRepository,
    private readonly projects: ProjectsService,
    private readonly tasks: TasksService,
    private readonly events: DriveAttachmentEvents,
  ) {}

  async list(userId: string, parent: AttachmentParent, id: string): Promise<DriveAttachment[]> {
    await this.requireParent(userId, parent, id);
    return parent === 'project' ? this.repo.listForProject(id) : this.repo.listForTask(id);
  }

  /**
   * 403 without Drive access, 404 if the file doesn't exist (or you can't
   * open it), 409 for a folder or a file already attached here.
   */
  async attach(
    userId: string,
    parent: AttachmentParent,
    id: string,
    driveFileId: string,
  ): Promise<DriveAttachment> {
    await this.requireParent(userId, parent, id);
    await this.drive.requireAccess(userId);
    const file = await this.drive.getFile(userId, driveFileId);
    if (file.mimeType === DRIVE_FOLDER_MIME) {
      throw conflict('That’s a folder. Pick a file inside it.');
    }
    const snapshot: DriveFileSnapshot = {
      driveFileId: file.id ?? driveFileId,
      name: file.name ?? '(untitled)',
      mimeType: file.mimeType ?? 'application/octet-stream',
      iconLink: file.iconLink ?? null,
      webViewLink: file.webViewLink ?? null,
      thumbnailLink: file.thumbnailLink ?? null,
      sizeBytes: file.size ? Number(file.size) : null,
      modifiedTime: file.modifiedTime ? new Date(file.modifiedTime) : null,
    };
    const attached =
      parent === 'project'
        ? await this.repo.attachToProject(id, snapshot)
        : await this.repo.attachToTask(id, snapshot);
    if (!attached) throw conflict(`That file is already attached to this ${parent}.`);
    this.events.changed({ userId, driveFileId: attached.driveFileId, change: 'attached' });
    return attached;
  }

  /** 404 if that attachment isn't on this project or task. */
  async detach(
    userId: string,
    parent: AttachmentParent,
    id: string,
    attachmentId: string,
  ): Promise<void> {
    await this.requireParent(userId, parent, id);
    const removed =
      parent === 'project'
        ? await this.repo.detachFromProject(id, attachmentId)
        : await this.repo.detachFromTask(id, attachmentId);
    if (removed) {
      this.events.changed({ userId, driveFileId: removed, change: 'detached' });
    } else {
      throw new NotFoundException({
        error: { code: 'NOT_FOUND', message: 'No such attachment here' },
      } satisfies ApiError);
    }
  }

  private async requireParent(userId: string, parent: AttachmentParent, id: string) {
    if (parent === 'project') await this.projects.get(userId, id);
    else await this.tasks.get(userId, id);
  }
}
