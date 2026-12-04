import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type ApiError,
  DRIVE_FOLDER_MIME,
  type DriveBrowseFile,
  type DriveBrowseQuery,
  type DriveBrowseResponse,
  GOOGLE_SCOPES,
} from '@pm/shared';

import { GoogleApiService } from '../google';
import { googleErrorMessage, googleStatus } from '../google/google-errors';

const FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const FILE_FIELDS = 'id,name,mimeType,iconLink,webViewLink,thumbnailLink,modifiedTime,size,trashed';
/** A slow Google must not hang a request. */
const TIMEOUT_MS = 20_000;
const PAGE_SIZE = 100;

/** Downloads can be bigger and slower than metadata. */
const CONTENT_TIMEOUT_MS = 60_000;

/** Workspace files can't be downloaded, only exported: to these. */
const WORKSPACE_EXPORTS: Partial<Record<string, string>> = {
  'application/vnd.google-apps.document': 'text/plain',
  'application/vnd.google-apps.presentation': 'text/plain',
  'application/vnd.google-apps.spreadsheet': 'text/csv',
};

/** A file past the size Raoly will read. */
export class FileTooLargeError extends Error {
  constructor(bytes: number, max: number) {
    super(
      `The file is too large to read (${String(Math.ceil(bytes / 1e6))} MB, limit ${String(Math.round(max / 1e6))} MB)`,
    );
    this.name = 'FileTooLargeError';
  }
}

/** Drive's file resource, as far as Raoly reads it. */
export interface DriveFile {
  id?: string;
  name?: string;
  mimeType?: string;
  iconLink?: string;
  webViewLink?: string;
  thumbnailLink?: string;
  modifiedTime?: string;
  size?: string;
  trashed?: boolean;
}

/** Drive said no: `status` is its HTTP status (googleStatus reads it). */
export class DriveError extends Error {
  constructor(
    message: string,
    readonly status: number | undefined,
  ) {
    super(message);
    this.name = 'DriveError';
  }
}

const apiError = (code: ApiError['error']['code'], message: string): ApiError => ({
  error: { code, message },
});

/**
 * Google Drive, read-only (`drive.readonly`), through its REST API with a
 * token from GoogleApiService. Personal Drive only (not shared drives).
 * Errors become ours: Drive refusing access → 403 (reconnect), anything else
 * → 502; a file that isn't there (or you can't open) → 404.
 */
@Injectable()
export class GoogleDriveService {
  constructor(private readonly google: GoogleApiService) {}

  /** 403 unless Google is connected with Drive access. */
  async requireAccess(userId: string): Promise<void> {
    const scopes = await this.google.grantedScopes(userId);
    if (!scopes) {
      throw new ForbiddenException(
        apiError('FORBIDDEN', 'Google isn’t connected. Connect it in Settings → Integrations.'),
      );
    }
    if (!scopes.includes(GOOGLE_SCOPES.drive)) {
      throw new ForbiddenException(
        apiError(
          'FORBIDDEN',
          'Raoly can’t read your Drive yet. Reconnect Google in Settings → Integrations and allow Drive.',
        ),
      );
    }
  }

  /**
   * A folder's contents (folders first, then by name), or with `search`,
   * files and folders anywhere in your Drive whose name contains it.
   * Trashed items never show.
   */
  async browse(userId: string, q: DriveBrowseQuery): Promise<DriveBrowseResponse> {
    await this.requireAccess(userId);
    const isSearch = q.search !== undefined;
    const driveQ = isSearch
      ? `name contains '${escapeDriveQ(q.search ?? '')}' and trashed = false`
      : `'${escapeDriveQ(q.folderId)}' in parents and trashed = false`;
    const params = new URLSearchParams({
      q: driveQ,
      fields: `nextPageToken,files(${FILE_FIELDS})`,
      pageSize: String(PAGE_SIZE),
      orderBy: 'folder,name_natural',
      spaces: 'drive',
    });
    if (q.pageToken) params.set('pageToken', q.pageToken);

    const data = await this.call<{ files?: DriveFile[]; nextPageToken?: string }>(
      userId,
      `${FILES_URL}?${params.toString()}`,
    );
    return {
      folderId: q.folderId,
      files: (data.files ?? []).filter((f) => f.id).map(toBrowseFile),
      nextPageToken: data.nextPageToken ?? null,
      isSearch,
    };
  }

  /** One file's current metadata. 404 if it doesn't exist, you can't open it, or it's in the trash. */
  async getFile(userId: string, fileId: string): Promise<DriveFile> {
    try {
      const file = await this.call<DriveFile>(
        userId,
        `${FILES_URL}/${encodeURIComponent(fileId)}?fields=${FILE_FIELDS}`,
      );
      if (!file.id || file.trashed) throw new DriveError('Not found', 404);
      return file;
    } catch (err) {
      if (err instanceof DriveError && err.status === 404) {
        throw new NotFoundException(
          apiError('NOT_FOUND', 'That Drive file doesn’t exist, or you can’t open it'),
        );
      }
      throw err;
    }
  }

  /**
   * A file's bytes: Google Docs and Slides exported as plain text, Sheets as
   * CSV (Workspace files have no bytes of their own), anything else
   * downloaded as is. Refuses past `maxBytes`. Drive failures as in `call`;
   * a missing file is a DriveError with status 404.
   */
  async fileContent(
    userId: string,
    file: { id: string; mimeType: string },
    maxBytes: number,
  ): Promise<Buffer> {
    const exportAs = WORKSPACE_EXPORTS[file.mimeType];
    const id = encodeURIComponent(file.id);
    const url = exportAs
      ? `${FILES_URL}/${id}/export?mimeType=${encodeURIComponent(exportAs)}`
      : `${FILES_URL}/${id}?alt=media`;
    const token = await this.google.getAccessToken(userId);
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(CONTENT_TIMEOUT_MS),
      });
    } catch (err) {
      throw toHttp(
        new DriveError(
          `Couldn’t reach Google Drive: ${err instanceof Error ? err.message : String(err)}`,
          undefined,
        ),
      );
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      const err = new DriveError(body?.error?.message ?? res.statusText, res.status);
      if (res.status === 404) throw err;
      throw toHttp(err);
    }
    const declared = Number(res.headers.get('content-length') ?? '0');
    if (declared > maxBytes) throw new FileTooLargeError(declared, maxBytes);
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > maxBytes) throw new FileTooLargeError(bytes.length, maxBytes);
    return bytes;
  }

  private async call<T>(userId: string, url: string): Promise<T> {
    const token = await this.google.getAccessToken(userId);
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      throw toHttp(
        new DriveError(
          `Couldn’t reach Google Drive: ${err instanceof Error ? err.message : String(err)}`,
          undefined,
        ),
      );
    }
    const body = (await res.json().catch(() => null)) as
      (T & { error?: { message?: string } }) | null;
    if (res.ok && body) return body;
    const err = new DriveError(body?.error?.message ?? res.statusText, res.status);
    if (res.status === 404) throw err; // the caller decides what "not found" means
    throw toHttp(err);
  }
}

/** Drive failures as ours: no access → 403 (reconnect), the rest → 502. */
function toHttp(err: DriveError): HttpException {
  const status = googleStatus(err);
  if (status === 401 || status === 403) {
    return new ForbiddenException(
      apiError(
        'FORBIDDEN',
        `Google Drive refused (${googleErrorMessage(err)}). Reconnect Google in Settings → Integrations.`,
      ),
    );
  }
  return new HttpException(apiError('INTERNAL', googleErrorMessage(err)), HttpStatus.BAD_GATEWAY);
}

export function toBrowseFile(f: DriveFile): DriveBrowseFile {
  return {
    id: f.id ?? '',
    name: f.name ?? '(untitled)',
    mimeType: f.mimeType ?? 'application/octet-stream',
    iconLink: f.iconLink ?? null,
    webViewLink: f.webViewLink ?? null,
    modifiedTime: f.modifiedTime ?? null,
    isFolder: f.mimeType === DRIVE_FOLDER_MIME,
    sizeBytes: f.size ? Number(f.size) : null,
  };
}

/**
 * Text inside a Drive query's single quotes: backslashes and quotes escaped
 * (Drive's grammar), so "Sam's notes" searches for exactly that.
 */
export function escapeDriveQ(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}
