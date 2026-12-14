import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type UpdatePreferencesInput,
  type UserPreferences,
  zUpdatePreferencesInput,
  zUserPreferences,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodBody } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiZodBody, ApiZodResponse } from '../common/swagger';
import { PreferencesService } from './preferences.service';

/** Settings → Notifications and Idle detection, saved on the account. */
@ApiTags('preferences')
@ApiErrorResponses(401)
@Controller('preferences')
export class PreferencesController {
  constructor(private readonly service: PreferencesService) {}

  @Get()
  @ApiOperation({
    operationId: 'getPreferences',
    summary: 'Your preferences (the defaults, with configuredAt null, until you change one)',
  })
  @ApiZodResponse({ status: 200, description: 'Preferences', schema: zUserPreferences })
  get(@CurrentUser('id') userId: string): Promise<UserPreferences> {
    return this.service.get(userId);
  }

  @Patch()
  @ApiOperation({ operationId: 'updatePreferences', summary: 'Change any of your preferences' })
  @ApiZodBody(zUpdatePreferencesInput)
  @ApiZodResponse({ status: 200, description: 'Preferences', schema: zUserPreferences })
  @ApiErrorResponses(400)
  update(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zUpdatePreferencesInput)) patch: UpdatePreferencesInput,
  ): Promise<UserPreferences> {
    return this.service.update(userId, patch);
  }
}
