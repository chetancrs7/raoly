import { Module } from '@nestjs/common';

import { TestAuthController } from './test-auth.controller';

/** E2E sign-in. AppModule imports it only when ENABLE_TEST_AUTH=true. */
@Module({ controllers: [TestAuthController] })
export class TestAuthModule {}
