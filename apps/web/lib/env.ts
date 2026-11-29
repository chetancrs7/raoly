// Next.js loads apps/web/.env.local automatically. Validation comes in a later branch.
export const env = Object.freeze({
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001',
});
