import { Injectable } from '@nestjs/common';
import { db, emailLog, type EmailLogRow } from '@pm/db';
import type { EmailKind, EmailLogEntry } from '@pm/shared';

/** `email_log`: one row per email Gmail accepted. */
@Injectable()
export class EmailLogRepository {
  async record(values: {
    userId: string;
    to: string;
    subject: string;
    providerMessageId: string;
    kind: EmailKind;
  }): Promise<EmailLogEntry> {
    const rows = await db.insert(emailLog).values(values).returning();
    const row = rows.at(0);
    if (!row) throw new Error('Insert returned no row');
    return toEntry(row);
  }
}

function toEntry(r: EmailLogRow): EmailLogEntry {
  return {
    id: r.id,
    to: r.to,
    subject: r.subject,
    providerMessageId: r.providerMessageId,
    kind: r.kind,
    sentAt: r.sentAt.toISOString(),
  };
}
