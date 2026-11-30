import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthSession } from '@pm/shared';

import type { AuthenticatedRequest } from '../types/authenticated-request';

/**
 * Injects the session (id, expiresAt) into a controller parameter.
 * Rarely needed — most controllers only care about the user — but useful
 * for audit logs and future features (e.g. "sign out other sessions").
 */
export const CurrentSession = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthSession['session'] => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    return req.session;
  },
);
