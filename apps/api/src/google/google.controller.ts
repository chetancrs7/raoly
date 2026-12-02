import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Logger,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type GoogleConnectError,
  type GoogleConnectionStatus,
  type GoogleConnectStart,
  type GoogleConnectStartResponse,
  zGoogleConnectionStatus,
  zGoogleConnectStart,
  zGoogleConnectStartResponse,
} from '@pm/shared';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request, Response } from 'express';

import { auth, CurrentUser, Public } from '../auth';
import { zodBody } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiZodBody, ApiZodResponse } from '../common/swagger';
import { env } from '../env';
import { GoogleAccountsRepository, toStatus } from './google-accounts.repository';
import { errorMessage, GoogleOAuthService } from './google-oauth.service';
import { GoogleStateService } from './google-state.service';

const DEFAULT_RETURN = '/settings/integrations';

/** An empty request body arrives as undefined: treat it as `{}`. */
const zConnectStartBody = zGoogleConnectStart.optional().transform((v) => v ?? {});

const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);

/**
 * Connect Google for API access, separate from Google sign-in:
 * connect-start → Google's consent screen → callback → back to the web app.
 */
@ApiTags('google')
@ApiErrorResponses(401)
@Controller('google')
export class GoogleController {
  private readonly logger = new Logger(GoogleController.name);

  constructor(
    private readonly oauth: GoogleOAuthService,
    private readonly accounts: GoogleAccountsRepository,
    private readonly state: GoogleStateService,
  ) {}

  @Get('status')
  @ApiOperation({
    operationId: 'getGoogleStatus',
    summary: 'Whether Google is connected for API access, as whom and with which scopes',
  })
  @ApiZodResponse({
    status: 200,
    description: 'Connection status',
    schema: zGoogleConnectionStatus,
  })
  async status(@CurrentUser('id') userId: string): Promise<GoogleConnectionStatus> {
    return toStatus(await this.accounts.findByUserId(userId));
  }

  /** Also reconnects (new consent, new tokens) when already connected. */
  @Post('connect-start')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'startGoogleConnect',
    summary: 'Start connecting Google: returns the consent URL to navigate to',
  })
  @ApiZodBody(zGoogleConnectStart, { required: false })
  @ApiZodResponse({
    status: 200,
    description: 'Google consent URL',
    schema: zGoogleConnectStartResponse,
  })
  @ApiErrorResponses(400)
  async connectStart(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zConnectStartBody)) body: GoogleConnectStart,
  ): Promise<GoogleConnectStartResponse> {
    const token = await this.state.issue({ userId, returnTo: body.returnTo ?? DEFAULT_RETURN });
    return { authUrl: this.oauth.buildAuthUrl(token) };
  }

  /**
   * Google sends the browser here after the consent screen. Public (the guard
   * would answer JSON), but it still checks two things: the single-use
   * `state` from connect-start, and that this browser is signed in as the
   * user who started. The second stops someone from sending you their own
   * consent link and getting your Google account attached to theirs.
   * Always answers with a redirect to the web app.
   */
  @Get('callback')
  @Public()
  @ApiExcludeEndpoint()
  async callback(
    @Query() query: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const back = (path: string, params: Record<string, string>) => {
      res.redirect(303, webUrl(path, params));
    };
    const fail = (error: GoogleConnectError, path = DEFAULT_RETURN) => {
      back(path, { error });
    };

    const stateToken = str(query.state);
    const entry = stateToken ? await this.state.consume(stateToken) : null;
    if (!entry) {
      fail('state_expired');
      return;
    }
    // From here the user started this flow; send them back where they were.
    if (str(query.error)) {
      fail(query.error === 'access_denied' ? 'access_denied' : 'oauth_failed', entry.returnTo);
      return;
    }
    const code = str(query.code);
    if (!code) {
      fail('oauth_failed', entry.returnTo);
      return;
    }

    const session = await auth.api
      .getSession({ headers: fromNodeHeaders(req.headers) })
      .catch(() => null);
    if (session?.user.id !== entry.userId) {
      fail('session_mismatch', entry.returnTo);
      return;
    }

    try {
      const tokens = await this.oauth.exchangeCode(code);
      if (!tokens.refresh_token) {
        fail('no_refresh_token', entry.returnTo);
        return;
      }
      const email = await this.oauth.getEmail(tokens.access_token);
      await this.accounts.upsert({
        userId: entry.userId,
        email,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        tokenExpiresAt: new Date(Date.now() + tokens.expires_in * 1000),
        scopes: tokens.scope.split(' ').filter(Boolean),
      });
      back(entry.returnTo, { connected: '1' });
    } catch (err) {
      this.logger.error(`Google connect failed for user ${entry.userId}: ${errorMessage(err)}`);
      fail('exchange_failed', entry.returnTo);
    }
  }

  /** Revokes access at Google (best-effort), then forgets the tokens. 204 even if not connected. */
  @Delete('disconnect')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'disconnectGoogle',
    summary: 'Disconnect Google: revoke the grant at Google and delete the tokens',
  })
  @ApiZodResponse({ status: 204, description: 'Disconnected' })
  async disconnect(@CurrentUser('id') userId: string): Promise<void> {
    const row = await this.accounts.findByUserId(userId);
    if (!row) return;
    // Revoking the refresh token also revokes its access tokens.
    await this.oauth.revoke(row.refreshToken);
    await this.accounts.delete(userId);
  }
}

/** A URL in the web app. Paths are validated on the way in; the origin check is a backstop. */
function webUrl(path: string, params: Record<string, string>): string {
  const base = new URL(env.WEB_URL);
  let url = new URL(path, base);
  if (url.origin !== base.origin) url = new URL(DEFAULT_RETURN, base);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}
