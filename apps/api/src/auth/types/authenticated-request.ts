import type { AuthSession } from '@pm/shared';
import type { Request } from 'express';

/**
 * Express Request enriched by the AuthGuard.
 * `user` and `session` are only set inside routes that are NOT marked
 * @Public() — the guard guarantees this invariant.
 */
export interface AuthenticatedRequest extends Request {
  user: AuthSession['user'];
  session: AuthSession['session'];
}
