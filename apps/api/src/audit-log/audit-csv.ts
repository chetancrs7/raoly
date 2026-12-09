import type { AuditLogEntry } from '@pm/shared';

/** The export's columns, in order. */
export const AUDIT_CSV_COLUMNS = [
  'created_at',
  'entity',
  'entity_id',
  'action',
  'primary_label',
  'secondary_label',
  'before',
  'after',
] as const;

/**
 * Audit rows as CSV (RFC 4180): a header, then a line per row, CRLF line
 * ends; `before`/`after` are JSON in their cells. Opens as-is in Excel,
 * Numbers and Sheets.
 */
export function auditCsv(items: AuditLogEntry[]): string {
  const lines = [
    AUDIT_CSV_COLUMNS.join(','),
    ...items.map((e) =>
      [
        e.createdAt,
        e.entity,
        e.entityId,
        e.action,
        e.context.primaryLabel,
        e.context.secondaryLabel ?? '',
        e.before ? JSON.stringify(e.before) : '',
        e.after ? JSON.stringify(e.after) : '',
      ]
        .map(csvCell)
        .join(','),
    ),
  ];
  return `${lines.join('\r\n')}\r\n`;
}

/**
 * One cell: quoted when it holds a comma, quote or line break, with quotes
 * doubled. A label starting with = + - @ (or a tab or CR) gets a leading '
 * so a spreadsheet shows it as text instead of running it as a formula.
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
