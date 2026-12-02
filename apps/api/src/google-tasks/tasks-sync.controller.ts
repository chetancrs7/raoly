import { Controller, HttpCode, HttpException, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type ApiError,
  type SyncAllResult,
  type SyncTaskResult,
  zId,
  zSyncAllResult,
  zSyncTaskResult,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodParam } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiUuidParam, ApiZodResponse } from '../common/swagger';
import { googleErrorMessage } from './google-tasks.client';
import { TaskSyncService } from './task-sync.service';

/** Google failed (not us, not the request): a 502 with Google's reason. */
async function viaGoogle<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (err) {
    if (err instanceof HttpException) throw err;
    throw new HttpException(
      { error: { code: 'INTERNAL', message: googleErrorMessage(err) } } satisfies ApiError,
      502,
    );
  }
}

/**
 * Push tasks to Google Tasks now. Saves already queue a push on their own;
 * these are for "Sync now" and "Sync all". Both need Google connected with
 * Tasks access (403 otherwise).
 */
@ApiTags('tasks')
@ApiErrorResponses(401, 403)
@Controller('tasks')
export class TasksSyncController {
  constructor(private readonly sync: TaskSyncService) {}

  @Post('sync-google-all')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'syncAllTasksToGoogle',
    summary: 'Push every task to Google Tasks (one list per project); failures are listed',
  })
  @ApiZodResponse({
    status: 200,
    description: 'What was created, updated and failed',
    schema: zSyncAllResult,
  })
  syncAll(@CurrentUser('id') userId: string): Promise<SyncAllResult> {
    return viaGoogle(() => this.sync.syncAll(userId));
  }

  @Post(':id/sync-google')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'syncTaskToGoogle',
    summary: 'Push one task to Google Tasks (create or update)',
  })
  @ApiUuidParam()
  @ApiZodResponse({
    status: 200,
    description: 'Created or updated in Google',
    schema: zSyncTaskResult,
  })
  @ApiErrorResponses(400, 404)
  syncOne(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<SyncTaskResult> {
    return viaGoogle(() => this.sync.syncOne(userId, id));
  }
}
