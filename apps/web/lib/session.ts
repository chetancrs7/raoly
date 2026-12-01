import { headers } from 'next/headers';
import { cache } from 'react';

import { authClient } from './auth-client';

/**
 * Reads the current session in a server component by forwarding the browser's
 * cookie to the API. Only the cookie is forwarded: passing every incoming
 * header (host, connection, …) to fetch is unnecessary and some are rejected.
 *
 * Wrapped in React's cache() so the (app) layout and the page it renders share
 * one API call per request.
 */
export const getServerSession = cache(async () => {
  const cookie = (await headers()).get('cookie') ?? '';
  const { data } = await authClient.getSession({ fetchOptions: { headers: { cookie } } });
  return data;
});
