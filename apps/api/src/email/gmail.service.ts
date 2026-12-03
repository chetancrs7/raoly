import { Injectable } from '@nestjs/common';
import MailComposer from 'nodemailer/lib/mail-composer';

import { GoogleApiService } from '../google';
import { EMAIL_BRAND } from './email-shell';

/** Gmail's REST send: works with the `gmail.send` scope (SMTP would need full mail access). */
const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
/** A slow Google must not hang a request. */
const TIMEOUT_MS = 20_000;

export interface OutgoingEmail {
  /** The connected Google address (Gmail sends as it regardless). */
  from: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/** Gmail said no: `status` is its HTTP status (googleStatus reads it). */
export class GmailSendError extends Error {
  constructor(
    message: string,
    readonly status: number | undefined,
  ) {
    super(message);
    this.name = 'GmailSendError';
  }
}

/**
 * Builds the message with nodemailer's MailComposer (RFC 5322: multipart
 * text + HTML, encoded headers for non-ASCII subjects, CRLFs, folding) and
 * sends it through Gmail's `users.messages.send` with a token from
 * GoogleApiService, the one place tokens are refreshed. Low level: features
 * call EmailService, which checks access, rate-limits and logs.
 */
@Injectable()
export class GmailService {
  constructor(private readonly google: GoogleApiService) {}

  async send(userId: string, email: OutgoingEmail): Promise<{ providerMessageId: string }> {
    const raw = (await buildMime(email)).toString('base64url');
    const token = await this.google.getAccessToken(userId);

    let res: Response;
    try {
      res = await fetch(SEND_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      throw new GmailSendError(
        `Couldn’t reach Gmail: ${err instanceof Error ? err.message : String(err)}`,
        undefined,
      );
    }

    const body = (await res.json().catch(() => null)) as {
      id?: string;
      error?: { message?: string };
    } | null;
    if (!res.ok) {
      throw new GmailSendError(body?.error?.message ?? res.statusText, res.status);
    }
    if (!body?.id) throw new GmailSendError('Gmail returned no message id', res.status);
    return { providerMessageId: body.id };
  }
}

/** The RFC 5322 message, from nodemailer (never hand-rolled). */
export function buildMime(email: OutgoingEmail): Promise<Buffer> {
  const composer = new MailComposer({
    from: { name: EMAIL_BRAND, address: email.from },
    to: email.to,
    subject: email.subject,
    text: email.text,
    ...(email.html ? { html: email.html } : {}),
  });
  return new Promise((resolve, reject) => {
    composer.compile().build((err, message) => {
      if (err) reject(err);
      else resolve(message);
    });
  });
}
