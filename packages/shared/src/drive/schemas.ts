import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';

/** Drive's folder MIME type. */
export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';

/** Drive ids: letters, digits, `-` and `_` (plus `root` for My Drive). */
export const zDriveId = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_-]+$/, 'Not a Drive id');

/**
 * A Drive file linked to a project or task: its Drive id plus metadata as it
 * was when attached (a rename in Drive doesn't change it; Open in Drive
 * always opens the current file).
 */
export const zDriveAttachment = z.object({
  id: zId,
  driveFileId: z.string(),
  name: z.string(),
  mimeType: z.string(),
  iconLink: z.string().nullable(),
  webViewLink: z.string().nullable(),
  thumbnailLink: z.string().nullable(),
  sizeBytes: z.number().int().nonnegative().nullable(),
  modifiedTime: zIsoDateTime.nullable(),
  addedAt: zIsoDateTime,
});
export type DriveAttachment = z.infer<typeof zDriveAttachment>;

export const zDriveAttachmentList = z.array(zDriveAttachment);
export type DriveAttachmentList = z.infer<typeof zDriveAttachmentList>;

/** A file or folder in the Drive picker (not necessarily attached). */
export const zDriveBrowseFile = z.object({
  id: z.string(),
  name: z.string(),
  mimeType: z.string(),
  iconLink: z.string().nullable(),
  webViewLink: z.string().nullable(),
  modifiedTime: zIsoDateTime.nullable(),
  isFolder: z.boolean(),
  sizeBytes: z.number().int().nonnegative().nullable(),
});
export type DriveBrowseFile = z.infer<typeof zDriveBrowseFile>;

/**
 * GET /drive/browse: a folder's contents (`root` is My Drive), or, with
 * `search`, files whose name contains it anywhere in your Drive.
 */
export const zDriveBrowseQuery = z.strictObject({
  folderId: zDriveId.default('root'),
  search: z.string().trim().min(1).max(200).optional(),
  pageToken: z.string().min(1).max(2048).optional(),
});
export type DriveBrowseQuery = z.infer<typeof zDriveBrowseQuery>;

export const zDriveBrowseResponse = z.object({
  folderId: z.string(),
  files: z.array(zDriveBrowseFile),
  nextPageToken: z.string().nullable(),
  isSearch: z.boolean(),
});
export type DriveBrowseResponse = z.infer<typeof zDriveBrowseResponse>;

/** POST /projects/:id/files and /tasks/:id/files. */
export const zAttachDriveFileInput = z.strictObject({
  driveFileId: zDriveId,
});
export type AttachDriveFileInput = z.infer<typeof zAttachDriveFileInput>;
