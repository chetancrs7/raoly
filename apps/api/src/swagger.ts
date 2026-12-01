import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

import { openApiModels } from './common/swagger';

export const SESSION_COOKIE = 'better-auth.session_token';

/**
 * The OpenAPI document for every Nest route. Served at /api/docs in dev and
 * written to openapi.json by `pnpm openapi:generate` (src/openapi/generate.ts).
 * BetterAuth's /api/auth/* handler is plain Express middleware, so it is not
 * part of the document (or the generated client).
 */
export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('PM Platform API')
    .setDescription('Personal project management platform — projects, tasks, time entries.')
    .setVersion('1.0')
    .addCookieAuth(
      SESSION_COOKIE,
      { type: 'apiKey', in: 'cookie', name: SESSION_COOKIE },
      'session',
    )
    .addSecurityRequirements('session')
    .build();

  const document = SwaggerModule.createDocument(app, config, {
    // Routes set explicit operationIds (they name the generated client's
    // functions and hooks); this is only the fallback.
    operationIdFactory: (controllerKey, methodKey) =>
      `${methodKey}${controllerKey.replace('Controller', '')}`,
  });

  document.components = {
    ...document.components,
    schemas: { ...document.components?.schemas, ...openApiModels() },
  };
  return document;
}
