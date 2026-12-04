import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiParam, ApiQuery, ApiResponse, type SchemaObject } from '@nestjs/swagger';
import { zApiError, zId } from '@pm/shared';
import type { z } from 'zod';

import { schemaRef, toOpenApi } from './models';

/**
 * Swagger decorators driven by the `@pm/shared` Zod schemas, so the OpenAPI
 * document — and the client generated from it — has the same types the
 * ZodValidationPipe enforces. No DTO classes, no @ApiProperty.
 */

/** A response whose body is a Zod schema (omit `schema` for an empty body). */
export function ApiZodResponse(options: {
  status: number;
  description: string;
  schema?: z.ZodType;
}) {
  const { status, description, schema } = options;
  return ApiResponse(
    schema ? { status, description, schema: schemaRef(schema, 'output') } : { status, description },
  );
}

/**
 * The request body, described by the schema the route validates against.
 * `required: false` for a body the client may leave out entirely.
 */
export function ApiZodBody(schema: z.ZodType, { required = true }: { required?: boolean } = {}) {
  return ApiBody({ required, schema: schemaRef(schema, 'input') });
}

/**
 * One query parameter per property of a Zod object schema. Arrays use the
 * OpenAPI default for queries (form, exploded): `?tags=a&tags=b`.
 */
export function ApiZodQuery(schema: z.ZodObject) {
  const json = toOpenApi(schema, 'input');
  const required = new Set(json.required ?? []);
  return applyDecorators(
    ...Object.entries(json.properties ?? {}).map(([name, property]) =>
      ApiQuery({ name, required: required.has(name), schema: property as SchemaObject }),
    ),
  );
}

/** A UUID path parameter (default `:id`). */
export function ApiUuidParam(name = 'id') {
  return ApiParam({ name, required: true, schema: toOpenApi(zId, 'input') });
}

const ERROR_DESCRIPTIONS: Record<number, string> = {
  400: 'Validation error',
  401: 'Not signed in',
  403: 'Not allowed (e.g. Google not connected, or a scope missing)',
  404: 'Not found, or not yours',
  409: 'Conflicts with existing data',
  429: 'Too many requests',
  502: 'An outside service (Google, Gemini) failed',
  503: 'Feature turned off on this server',
};

/** ApiError-envelope responses for the given status codes. */
export function ApiErrorResponses(...statuses: (keyof typeof ERROR_DESCRIPTIONS)[]) {
  return applyDecorators(
    ...statuses.map((status) =>
      ApiZodResponse({
        status,
        description: ERROR_DESCRIPTIONS[status] ?? 'Error',
        schema: zApiError,
      }),
    ),
  );
}
