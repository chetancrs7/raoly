import { z } from 'zod';

import { zIsoDateTime } from '../common';

/**
 * GET /export: everything the user owns as a ZIP of per-table JSON. The
 * date range narrows the dated tables (see the API's export service);
 * profile, settings and account rows always come whole.
 */
export const zExportQuery = z.object({
  dateFrom: zIsoDateTime.optional(),
  dateTo: zIsoDateTime.optional(),
  // Query strings: stringbool maps "false" to false (z.coerce.boolean wouldn't).
  /** Vector columns (task descriptions, Drive chunks). Large, rarely useful. */
  includeEmbeddings: z.stringbool().default(false),
  includeAudit: z.stringbool().default(true),
});
export type ExportQuery = z.infer<typeof zExportQuery>;

/** Bumped whenever a file's shape changes, so a reader can tell versions apart. */
export const EXPORT_SCHEMA_VERSION = '1.0';

/** manifest.json at the root of the export folder. */
export const zExportManifest = z.object({
  schemaVersion: z.string(),
  exportDate: zIsoDateTime,
  userId: z.string(),
  dateFrom: zIsoDateTime.nullable(),
  dateTo: zIsoDateTime.nullable(),
  includes: z.object({ embeddings: z.boolean(), audit: z.boolean() }),
  /** Rows per file, keyed by file name without `.json`. */
  counts: z.record(z.string(), z.number().int().nonnegative()),
  /** Tables that hit the per-table row cap, so the file is incomplete. */
  truncated: z.array(z.string()),
  notes: z.array(z.string()),
});
export type ExportManifest = z.infer<typeof zExportManifest>;
