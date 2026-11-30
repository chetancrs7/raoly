import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ApiError, AuthSession } from '@pm/shared';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request } from 'express';

import { auth } from '../auth.instance';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import type { AuthenticatedRequest } from '../types/authenticated-request';

type BetterAuthSession = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;

function unauthorized(message: string): UnauthorizedException {
  return new UnauthorizedException({
    error: { code: 'UNAUTHORIZED', message },
  } satisfies ApiError);
}

/**
 * Narrows BetterAuth's session to the `@pm/shared` AuthSession contract.
 * Picks fields explicitly rather than casting, so controllers never see the
 * session token, IP or user agent, and `expiresAt` really is an ISO string.
 */
function toAuthSession({ user, session }: BetterAuthSession): AuthSession {
  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      image: user.image ?? null,
      emailVerified: user.emailVerified,
      phoneNumber: user.phoneNumber ?? null,
      phoneNumberVerified: user.phoneNumberVerified ?? false,
    },
    session: { id: session.id, expiresAt: session.expiresAt.toISOString() },
  };
}

/**
 * Global, default-deny guard. Every Nest route needs a valid BetterAuth
 * session unless the handler or its controller is marked @Public().
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly logger = new Logger(AuthGuard.name);

  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // HTTP only. There are no WebSocket/RPC transports yet; they would need
    // their own guard, so deny rather than silently allow.
    if (context.getType() !== 'http') return false;

    // @Public() on the handler wins over the controller.
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic === true) return true;

    const req = context.switchToHttp().getRequest<Request>();

    let session: BetterAuthSession | null;
    try {
      session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    } catch (err) {
      this.logger.debug(
        `Session lookup failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      throw unauthorized('Invalid or expired session');
    }

    // A missing, malformed, badly signed or expired cookie all end up here.
    if (!session) throw unauthorized('Authentication required');

    const { user, session: sessionInfo } = toAuthSession(session);
    const authed = req as AuthenticatedRequest;
    authed.user = user;
    authed.session = sessionInfo;
    return true;
  }
}
