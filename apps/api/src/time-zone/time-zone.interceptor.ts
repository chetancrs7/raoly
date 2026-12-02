import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Observable } from 'rxjs';

import type { AuthenticatedRequest } from '../auth';
import { TIME_ZONE_HEADER, UserTimeZoneService } from './user-time-zone.service';

/**
 * Remembers the signed-in user's time zone from the `X-Time-Zone` header.
 * Runs after the auth guard, so `req.user` is set on protected routes; public
 * routes and requests without the header pass straight through.
 */
@Injectable()
export class TimeZoneInterceptor implements NestInterceptor {
  constructor(private readonly zones: UserTimeZoneService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() === 'http') {
      const req = context.switchToHttp().getRequest<Partial<AuthenticatedRequest>>();
      const header = req.headers?.[TIME_ZONE_HEADER];
      if (req.user && typeof header === 'string') void this.zones.remember(req.user.id, header);
    }
    return next.handle();
  }
}
