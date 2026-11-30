import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import { AuthGuard } from './guards';

/**
 * Registers AuthGuard for every Nest route (default-deny; opt out with
 * @Public()). BetterAuth's /api/auth/* handler is mounted in main.ts outside
 * the Nest router, so the guard never sees those requests.
 */
@Module({
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
})
export class AuthModule {}
