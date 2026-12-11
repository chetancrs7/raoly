import { createHmac, randomBytes } from 'node:crypto';

import {
  Body,
  Controller,
  HttpCode,
  Logger,
  NotFoundException,
  type OnModuleInit,
  Post,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { db, eq, session, user } from '@pm/db';
import { z } from 'zod';

import { Public } from '../auth';
import { env } from '../env';

// Only *.test addresses (the TLD reserved for testing, RFC 6761): with this
// switched on against a development database it can't hand out a session
// for, or delete, a real account, nor the seeded demo user (demo@pm.local).
const zTestEmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email())
  .refine((e) => e.endsWith('.test'));

const zSessionInput = z.object({ email: zTestEmail });
const zCleanupInput = z.object({ userId: z.uuid() });

const SESSION_HOURS = 24;

/**
 * Test-only sign-in for the E2E suite: Google sign-in can't be automated.
 *
 * Mounted only when ENABLE_TEST_AUTH=true (AppModule imports the module
 * conditionally), so without it the routes don't exist at all; the check in
 * each handler is a second layer. Invalid input answers 404 like a missing
 * route, so nothing says what would be accepted.
 */
@ApiExcludeController()
@Public()
@Controller('test/auth')
export class TestAuthController implements OnModuleInit {
  private readonly logger = new Logger(TestAuthController.name);

  onModuleInit() {
    this.logger.warn('ENABLE_TEST_AUTH=true: /test/auth is mounted. Never in production.');
  }

  /**
   * Finds or creates the user for `email` and opens a fresh session.
   * `cookie` is the value for the `better-auth.session_token` cookie: Better
   * Auth signs it (token.HMAC-SHA256 with BETTER_AUTH_SECRET), so the raw
   * token alone isn't accepted.
   */
  @Post('session')
  @HttpCode(200)
  async createSession(@Body() raw: unknown) {
    ensureEnabled();
    const input = zSessionInput.safeParse(raw);
    if (!input.success) throw new NotFoundException();
    const { email } = input.data;

    const existing = (await db.select({ id: user.id }).from(user).where(eq(user.email, email))).at(
      0,
    );
    const created = existing
      ? undefined
      : (
          await db
            .insert(user)
            .values({ email, name: 'E2E Test User', emailVerified: true })
            .returning({ id: user.id })
        ).at(0);
    const userId = existing?.id ?? created?.id;
    if (!userId) throw new NotFoundException();

    const sessionToken = randomBytes(32).toString('hex');
    await db.insert(session).values({
      userId,
      token: sessionToken,
      expiresAt: new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000),
      ipAddress: 'test',
      userAgent: 'playwright',
      updatedAt: new Date(),
    });

    const signature = createHmac('sha256', env.BETTER_AUTH_SECRET)
      .update(sessionToken)
      .digest('base64');
    return {
      userId,
      email,
      sessionToken,
      cookie: { name: 'better-auth.session_token', value: `${sessionToken}.${signature}` },
    };
  }

  /** Deletes a test user; every table referencing it cascades. */
  @Post('cleanup')
  @HttpCode(204)
  async cleanup(@Body() raw: unknown) {
    ensureEnabled();
    const input = zCleanupInput.safeParse(raw);
    if (!input.success) throw new NotFoundException();
    const { userId } = input.data;
    const row = (await db.select({ email: user.email }).from(user).where(eq(user.id, userId))).at(
      0,
    );
    if (!row || !zTestEmail.safeParse(row.email).success) throw new NotFoundException();
    await db.delete(user).where(eq(user.id, userId));
  }
}

function ensureEnabled() {
  if (env.ENABLE_TEST_AUTH !== 'true') throw new NotFoundException();
}
