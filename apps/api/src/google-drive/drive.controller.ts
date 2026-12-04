import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  type AttachDriveFileInput,
  type DriveAttachment,
  type DriveAttachmentList,
  type DriveBrowseQuery,
  type DriveBrowseResponse,
  zAttachDriveFileInput,
  zDriveAttachment,
  zDriveAttachmentList,
  zDriveBrowseQuery,
  zDriveBrowseResponse,
  zId,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodBody, zodParam, zodQuery } from '../common/pipes/zod-validation.pipe';
import {
  ApiErrorResponses,
  ApiUuidParam,
  ApiZodBody,
  ApiZodQuery,
  ApiZodResponse,
} from '../common/swagger';
import { DriveAttachmentsService } from './drive-attachments.service';
import { GoogleDriveService } from './google-drive.service';

/** The Drive picker: browse folders or search by name. */
@ApiTags('drive')
@ApiErrorResponses(401)
@Controller('drive')
export class DriveBrowseController {
  constructor(private readonly drive: GoogleDriveService) {}

  /** 403 without Drive access, 502 if Drive fails. */
  @Get('browse')
  @ApiOperation({
    operationId: 'browseDrive',
    summary: 'A Drive folder’s contents (root: My Drive), or files whose name contains `search`',
  })
  @ApiZodQuery(zDriveBrowseQuery)
  @ApiZodResponse({ status: 200, description: 'Folder contents', schema: zDriveBrowseResponse })
  @ApiErrorResponses(400, 403)
  browse(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zDriveBrowseQuery)) q: DriveBrowseQuery,
  ): Promise<DriveBrowseResponse> {
    return this.drive.browse(userId, q);
  }
}

const AttachmentIdParam = () =>
  ApiParam({ name: 'attachmentId', required: true, schema: { type: 'string', format: 'uuid' } });

/** Drive files linked to a project. 404 for a project that isn't yours. */
@ApiTags('drive')
@ApiErrorResponses(401)
@Controller('projects')
export class ProjectFilesController {
  constructor(private readonly files: DriveAttachmentsService) {}

  @Get(':id/files')
  @ApiOperation({ operationId: 'listProjectFiles', summary: 'Drive files attached to a project' })
  @ApiUuidParam()
  @ApiZodResponse({ status: 200, description: 'Newest first', schema: zDriveAttachmentList })
  @ApiErrorResponses(400, 404)
  list(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<DriveAttachmentList> {
    return this.files.list(userId, 'project', id);
  }

  /** 403 without Drive access; 404 file not found; 409 a folder or already attached. */
  @Post(':id/files')
  @HttpCode(201)
  @ApiOperation({ operationId: 'attachProjectFile', summary: 'Attach a Drive file to a project' })
  @ApiUuidParam()
  @ApiZodBody(zAttachDriveFileInput)
  @ApiZodResponse({ status: 201, description: 'Attached', schema: zDriveAttachment })
  @ApiErrorResponses(400, 403, 404, 409)
  attach(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Body(zodBody(zAttachDriveFileInput)) body: AttachDriveFileInput,
  ): Promise<DriveAttachment> {
    return this.files.attach(userId, 'project', id, body.driveFileId);
  }

  @Delete(':id/files/:attachmentId')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'detachProjectFile',
    summary: 'Remove a file from a project (it stays in Drive)',
  })
  @ApiUuidParam()
  @AttachmentIdParam()
  @ApiZodResponse({ status: 204, description: 'Removed' })
  @ApiErrorResponses(400, 404)
  async detach(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Param('attachmentId', zodParam(zId)) attachmentId: string,
  ): Promise<void> {
    await this.files.detach(userId, 'project', id, attachmentId);
  }
}

/** Drive files linked to a task. 404 for a task that isn't yours. */
@ApiTags('drive')
@ApiErrorResponses(401)
@Controller('tasks')
export class TaskFilesController {
  constructor(private readonly files: DriveAttachmentsService) {}

  @Get(':id/files')
  @ApiOperation({ operationId: 'listTaskFiles', summary: 'Drive files attached to a task' })
  @ApiUuidParam()
  @ApiZodResponse({ status: 200, description: 'Newest first', schema: zDriveAttachmentList })
  @ApiErrorResponses(400, 404)
  list(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<DriveAttachmentList> {
    return this.files.list(userId, 'task', id);
  }

  /** 403 without Drive access; 404 file not found; 409 a folder or already attached. */
  @Post(':id/files')
  @HttpCode(201)
  @ApiOperation({ operationId: 'attachTaskFile', summary: 'Attach a Drive file to a task' })
  @ApiUuidParam()
  @ApiZodBody(zAttachDriveFileInput)
  @ApiZodResponse({ status: 201, description: 'Attached', schema: zDriveAttachment })
  @ApiErrorResponses(400, 403, 404, 409)
  attach(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Body(zodBody(zAttachDriveFileInput)) body: AttachDriveFileInput,
  ): Promise<DriveAttachment> {
    return this.files.attach(userId, 'task', id, body.driveFileId);
  }

  @Delete(':id/files/:attachmentId')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'detachTaskFile',
    summary: 'Remove a file from a task (it stays in Drive)',
  })
  @ApiUuidParam()
  @AttachmentIdParam()
  @ApiZodResponse({ status: 204, description: 'Removed' })
  @ApiErrorResponses(400, 404)
  async detach(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Param('attachmentId', zodParam(zId)) attachmentId: string,
  ): Promise<void> {
    await this.files.detach(userId, 'task', id, attachmentId);
  }
}
