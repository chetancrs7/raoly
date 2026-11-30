import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { ApiError } from '@pm/shared';
import type { z } from 'zod';

/**
 * Validates a request value against a Zod schema. The handler receives the
 * parsed output (trimmed strings, coerced numbers, defaults applied).
 * On failure: 400 with the ApiError envelope and per-field messages in
 * `details`, keyed by dotted path (`_` for the value itself).
 */
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.output<T> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;

    const details: Record<string, string[]> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.length > 0 ? issue.path.join('.') : '_';
      (details[key] ??= []).push(issue.message);
    }
    throw new BadRequestException({
      error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details },
    } satisfies ApiError);
  }
}

/**
 * `@Body(zodBody(zCreateProjectInput)) input: CreateProjectInput`
 *
 * A factory rather than an injectable pipe class: Nest can't pass a schema to
 * a pipe it instantiates itself, so each route gets its own instance.
 */
export const zodBody = <T extends z.ZodType>(schema: T) => new ZodValidationPipe(schema);

/**
 * `@Query(zodQuery(schema))` — query values arrive as strings (or string
 * arrays), so numeric/boolean fields need `z.coerce.*` / `z.stringbool()`.
 */
export const zodQuery = zodBody;

/** `@Param('id', zodParam(zId))` — route params are always strings. */
export const zodParam = zodBody;
