import { useGetGoogleStatus } from '@pm/api-client';
import { GOOGLE_SCOPES } from '@pm/shared';
import { formatDistanceToNow, parseISO } from 'date-fns';

export type DriveAccess = 'loading' | 'not_connected' | 'needs_reconnect' | 'ready';

/** Whether Raoly may read Drive (the `drive.readonly` scope). */
export function useDriveAccess(): DriveAccess {
  const status = useGetGoogleStatus();
  if (!status.data) return 'loading';
  if (!status.data.connected) return 'not_connected';
  return status.data.scopes.includes(GOOGLE_SCOPES.drive) ? 'ready' : 'needs_reconnect';
}

export interface FileKind {
  /** The tile's text: "DOC", "PDF", "PNG". */
  ext: string;
  /** "Google Doc", "PDF", "Image". */
  label: string;
  /** Tile background and text, from the design's tints. */
  tile: [string, string];
  /** Google's own formats have no size; show when they were edited instead. */
  native: boolean;
}

const SKY: [string, string] = ['#1C2433', '#7FB2E8'];
const MINT: [string, string] = ['#1F3327', '#8FD4A8'];
const BUTTER: [string, string] = ['#332C17', '#E8C468'];
const CORAL: [string, string] = ['#3A1F1C', '#E58A80'];
const LILAC: [string, string] = ['#262033', '#A99BE6'];
const NEUTRAL: [string, string] = ['#262626', '#A3A29C'];

const GOOGLE_KINDS: Partial<Record<string, Omit<FileKind, 'native'>>> = {
  'application/vnd.google-apps.document': { ext: 'DOC', label: 'Google Doc', tile: SKY },
  'application/vnd.google-apps.spreadsheet': { ext: 'SHEET', label: 'Google Sheet', tile: MINT },
  'application/vnd.google-apps.presentation': {
    ext: 'SLIDE',
    label: 'Google Slides',
    tile: BUTTER,
  },
  'application/vnd.google-apps.form': { ext: 'FORM', label: 'Google Form', tile: LILAC },
  'application/vnd.google-apps.drawing': { ext: 'DRAW', label: 'Google Drawing', tile: CORAL },
  'application/vnd.google-apps.folder': { ext: 'DIR', label: 'Folder', tile: NEUTRAL },
};

/** The design's file tile and label for a MIME type (and the name's extension). */
export function fileKind(mimeType: string, name: string): FileKind {
  const google = GOOGLE_KINDS[mimeType];
  if (google) return { ...google, native: true };
  const dot = name.lastIndexOf('.');
  const fromName = dot > 0 ? name.slice(dot + 1).toUpperCase() : '';
  const ext = fromName && fromName.length <= 4 ? fromName : '';
  if (mimeType === 'application/pdf')
    return { ext: 'PDF', label: 'PDF', tile: CORAL, native: false };
  if (mimeType.startsWith('image/'))
    return { ext: ext || 'IMG', label: 'Image', tile: LILAC, native: false };
  if (mimeType.startsWith('video/'))
    return { ext: ext || 'VID', label: 'Video', tile: LILAC, native: false };
  if (mimeType.startsWith('audio/'))
    return { ext: ext || 'AUD', label: 'Audio', tile: LILAC, native: false };
  if (mimeType.includes('spreadsheet') || mimeType.includes('excel') || mimeType === 'text/csv') {
    return { ext: ext || 'XLS', label: 'Spreadsheet', tile: MINT, native: false };
  }
  if (mimeType.includes('presentation') || mimeType.includes('powerpoint')) {
    return { ext: ext || 'PPT', label: 'Presentation', tile: BUTTER, native: false };
  }
  if (mimeType.includes('word') || mimeType.startsWith('text/')) {
    return { ext: ext || 'TXT', label: 'Document', tile: SKY, native: false };
  }
  return { ext: ext || 'FILE', label: 'File', tile: NEUTRAL, native: false };
}

/** "412 KB", "1.2 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value >= 10 ? Math.round(value).toString() : value.toFixed(1)} ${units[unit] ?? 'TB'}`;
}

/** The design's second line: "Google Doc · edited yesterday", "Image · 412 KB". */
export function fileMeta(file: {
  mimeType: string;
  name: string;
  sizeBytes: number | null;
  modifiedTime: string | null;
}): string {
  const kind = fileKind(file.mimeType, file.name);
  if (!kind.native && file.sizeBytes !== null)
    return `${kind.label} · ${formatBytes(file.sizeBytes)}`;
  if (file.modifiedTime) {
    return `${kind.label} · edited ${formatDistanceToNow(parseISO(file.modifiedTime), { addSuffix: true })}`;
  }
  return kind.label;
}
