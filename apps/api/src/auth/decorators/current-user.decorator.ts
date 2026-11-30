import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthUser } from '@pm/shared';

import type { AuthenticatedRequest } from '../types/authenticated-request';

/**
 * Injects the authenticated user into a controller parameter.
 *
 *   @Get('me')
 *   me(@CurrentUser() user: AuthUser) { return { user }; }
 *
 * Or a single field:
 *
 *   me(@CurrentUser('email') email: string) { ... }
 *
 * Only meaningful on guarded routes; on a @Public() route there is no user.
 */
export const CurrentUser = createParamDecorator(
  (field: keyof AuthUser | undefined, ctx: ExecutionContext) => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    return field ? req.user[field] : req.user;
  },
);
