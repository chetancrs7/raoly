import { Module } from '@nestjs/common';

import { GoogleModule } from '../google';
import { ProjectsModule } from '../projects';
import { TasksModule } from '../tasks';
import {
  DriveBrowseController,
  ProjectFilesController,
  TaskFilesController,
} from './drive.controller';
import { DriveAttachmentEvents } from './drive-attachment.events';
import { DriveAttachmentsRepository } from './drive-attachments.repository';
import { DriveAttachmentsService } from './drive-attachments.service';
import { GoogleDriveService } from './google-drive.service';

/** Google Drive (read-only): the picker, and files linked to projects and tasks. */
@Module({
  imports: [GoogleModule, ProjectsModule, TasksModule],
  controllers: [DriveBrowseController, ProjectFilesController, TaskFilesController],
  providers: [
    GoogleDriveService,
    DriveAttachmentsService,
    DriveAttachmentsRepository,
    DriveAttachmentEvents,
  ],
  exports: [GoogleDriveService, DriveAttachmentEvents],
})
export class GoogleDriveModule {}
