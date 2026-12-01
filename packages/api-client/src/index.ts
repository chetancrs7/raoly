// The only hand-written entry point; everything under ./generated is written by
// orval (`pnpm codegen`): one folder per API tag, plus the shared models.
export * from './generated';
export * from './generated/model';
export { ApiClientError, customFetch } from './http-client';
