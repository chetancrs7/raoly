import { Module } from '@nestjs/common';

import { GoogleController } from './google.controller';
import { GoogleAccountsRepository } from './google-accounts.repository';
import { GoogleApiService } from './google-api.service';
import { GoogleOAuthService } from './google-oauth.service';
import { GoogleStateService } from './google-state.service';

/**
 * Google API access: the connect flow and the stored tokens. Other modules
 * import GoogleModule and inject GoogleApiService for a valid access token.
 */
@Module({
  controllers: [GoogleController],
  providers: [GoogleOAuthService, GoogleAccountsRepository, GoogleStateService, GoogleApiService],
  exports: [GoogleApiService],
})
export class GoogleModule {}
