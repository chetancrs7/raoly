// Side-effect import first: placeholder env before anything reads it.
import './placeholder-env';

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { NestFactory } from '@nestjs/core';

import { AppModule } from '../app.module';
import { buildOpenApiDocument } from '../swagger';

/**
 * Writes the OpenAPI document to <repo>/openapi.json — the input for
 * @pm/api-client's codegen and what CI diffs against.
 *
 * Built by webpack as a second entry (dist/openapi.js) so it runs the exact
 * compiled code the API serves, decorator metadata included. Run it with
 * `pnpm openapi:generate`. `app.init()` without `listen()`: no port is bound.
 */
async function main(): Promise<void> {
  // Nest types its options as a class, but the documented API takes a plain object.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.init();

  const document = buildOpenApiDocument(app);
  // dist/openapi.js → apps/api/dist → repo root
  const outPath = resolve(__dirname, '../../../openapi.json');
  writeFileSync(outPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');

  console.log(`✓ wrote ${outPath} (${String(Object.keys(document.paths).length)} paths)`);
  await app.close();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
