'use client';

import { useGetGoogleStatus } from '@pm/api-client';
import { GOOGLE_SCOPES } from '@pm/shared';

export type GmailAccess = 'loading' | 'not_connected' | 'needs_reconnect' | 'ready';

/** Whether Raoly may send email from your Gmail (the `gmail.send` scope). */
export function useGmailAccess(): GmailAccess {
  const status = useGetGoogleStatus();
  if (!status.data) return 'loading';
  if (!status.data.connected) return 'not_connected';
  return status.data.scopes.includes(GOOGLE_SCOPES.gmailSend) ? 'ready' : 'needs_reconnect';
}
