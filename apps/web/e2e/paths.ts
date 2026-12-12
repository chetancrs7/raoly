/** Files global setup writes and teardown removes (gitignored). */
export const AUTH_STATE_PATH = 'e2e/.auth/state.json';
export const AUTH_USER_PATH = 'e2e/.auth/user.json';

/** The API the app talks to; tests call it directly to arrange and check. */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

/**
 * The shared test user. *.test only: the API's test sign-in refuses any
 * other address (RFC 6761 reserves .test for testing).
 */
export const TEST_EMAIL = 'e2e@raoly.test';
