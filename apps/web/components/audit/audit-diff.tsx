import type { AuditLogEntry } from '@pm/shared';

import {
  AUDIT_ENTITY_NOUN,
  type AuditNames,
  changedFields,
  fieldLabel,
  formatFieldValue,
  snapshotFields,
} from '@/lib/audit';

/**
 * The expanded body of an audit row.
 * - update: only the fields that changed, before (struck through) and after.
 * - create: every field of the entry as it was created.
 * - delete: every field of the entry as it last was.
 */
export function AuditDiff({ entry, names }: { entry: AuditLogEntry; names: AuditNames }) {
  // A moved time block has both sides, so it reads like an edit.
  if (entry.action === 'update' || (entry.action === 'block' && entry.before)) {
    const keys = changedFields(entry.before, entry.after);
    if (keys.length === 0) {
      return <p className="text-xs text-ink-muted">Saved with no field changes.</p>;
    }
    return (
      <div className="overflow-x-auto rounded-inner border border-border">
        <table className="w-full text-left text-xs">
          <thead className="bg-inner-card text-ink-muted">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                Field
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Before
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                After
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {keys.map((key) => (
              <tr key={key}>
                <th scope="row" className="px-3 py-2 font-medium text-ink-soft">
                  {fieldLabel(key)}
                </th>
                <td className="px-3 py-2 text-ink-muted line-through decoration-ink-faint">
                  {formatFieldValue(key, entry.before?.[key], names)}
                </td>
                <td className="px-3 py-2 text-ink">
                  {formatFieldValue(key, entry.after?.[key], names)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  // create and block show the new state; delete and unblock the last one.
  const snapshot = entry.after ?? entry.before;
  const keys = snapshotFields(snapshot);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-ink-muted">{captionFor(entry)}</p>
      {keys.length === 0 ? (
        <p className="text-xs text-ink-muted">No snapshot was recorded.</p>
      ) : (
        <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1.5 rounded-inner border border-border px-3 py-2.5 text-xs">
          {keys.map((key) => (
            <div key={key} className="contents">
              <dt className="text-ink-muted">{fieldLabel(key)}</dt>
              <dd className="min-w-0 break-words text-ink">
                {formatFieldValue(key, snapshot?.[key], names)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

function captionFor(entry: AuditLogEntry): string {
  const noun = AUDIT_ENTITY_NOUN[entry.entity];
  switch (entry.action) {
    case 'create':
      return `The ${noun} as it was created`;
    case 'block':
      return 'The time block';
    case 'unblock':
      return 'The time block that was removed';
    default:
      return `The ${noun} as it last was`;
  }
}
