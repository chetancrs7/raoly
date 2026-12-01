import { Controller, Get } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { AuthUser } from '@pm/shared';

import { AppService, type HealthResponse } from './app.service';
import { CurrentUser, Public } from './auth';

// Infrastructure routes (health check, auth canary) — not part of the
// business API, so not in openapi.json or the generated client.
@ApiExcludeController()
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  /** Used by CI, Docker healthchecks and uptime monitoring — must stay public. */
  @Public()
  @Get('health')
  getHealth(): HealthResponse {
    return this.appService.getHealth();
  }

  /**
   * Smoke-test endpoint for the auth guard: returns the signed-in user.
   * Not part of the business API; kept as a canary for debugging auth.
   */
  @Get('me')
  getMe(@CurrentUser() user: AuthUser): { user: AuthUser } {
    return { user };
  }
}
