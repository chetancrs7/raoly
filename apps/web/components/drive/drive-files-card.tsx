'use client';

import {
  getListProjectFilesQueryKey,
  getListTaskFilesQueryKey,
  useAttachProjectFile,
  useAttachTaskFile,
  useDetachProjectFile,
  useDetachTaskFile,
  useListProjectFiles,
  useListTaskFiles,
} from '@pm/api-client';
import type { DriveAttachment, DriveBrowseFile } from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Paperclip, Search, X } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';

import { DriveFilePickerDialog } from './drive-file-picker-dialog';
import { fileMeta, useDriveAccess } from './drive-files';
import { FileTile } from './file-tile';

export type FilesParent = 'task' | 'project';

/**
 * TaskDetail.html "Files from Google Drive" (also the project's Files ·
 * Drive tab): linked files with their type, size or last edit, and Open in
 * Drive ↗; Search Drive and Attach file open the picker. The list and
 * removing need no Google; attaching needs Drive access.
 */
export function DriveFilesCard({ parent, id }: { parent: FilesParent; id: string }) {
  const qc = useQueryClient();
  const access = useDriveAccess();
  const projectFiles = useListProjectFiles(id, { query: { enabled: parent === 'project' } });
  const taskFiles = useListTaskFiles(id, { query: { enabled: parent === 'task' } });
  const list = parent === 'project' ? projectFiles : taskFiles;
  const attachProject = useAttachProjectFile();
  const attachTask = useAttachTaskFile();
  const [picker, setPicker] = useState<null | 'browse' | 'search'>(null);
  const [picking, setPicking] = useState<string | null>(null);

  const attachedIds = useMemo(
    () => new Set((list.data ?? []).map((f) => f.driveFileId)),
    [list.data],
  );
  const queryKey =
    parent === 'project' ? getListProjectFilesQueryKey(id) : getListTaskFilesQueryKey(id);

  async function attach(file: DriveBrowseFile) {
    setPicking(file.id);
    try {
      const data = { driveFileId: file.id };
      const attached =
        parent === 'project'
          ? await attachProject.mutateAsync({ id, data })
          : await attachTask.mutateAsync({ id, data });
      toast.success(`Attached “${attached.name}”`);
      setPicker(null);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPicking(null);
      await qc.invalidateQueries({ queryKey });
    }
  }

  const canAttach = access === 'ready';
  return (
    <section
      aria-labelledby={`drive-files-${id}`}
      className="flex min-w-0 flex-col gap-3.5 rounded-card border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={`drive-files-${id}`} className="flex-1 font-display text-base font-medium">
          Files from Google Drive
        </h2>
        {canAttach ? (
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setPicker('search');
              }}
            >
              <Search strokeWidth={1.6} aria-hidden /> Search Drive
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setPicker('browse');
              }}
            >
              <Paperclip strokeWidth={1.6} aria-hidden /> Attach file
            </Button>
          </>
        ) : (
          access !== 'loading' && (
            <span className="text-xs text-ink-faint">
              {access === 'not_connected'
                ? 'Connect Google to attach files · '
                : 'Drive not allowed · '}
              <Link
                href="/settings/integrations"
                className="text-ink-muted underline decoration-current/40 underline-offset-4 hover:decoration-current"
              >
                {access === 'not_connected' ? 'Integrations' : 'Reconnect'}
              </Link>
            </span>
          )
        )}
      </div>

      {list.isPending ? (
        <div className="flex flex-col gap-2">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-[60px] w-full rounded-[14px]" />
          ))}
        </div>
      ) : list.isError ? (
        <p className="text-sm text-coral">
          Couldn’t load files: {getErrorMessage(list.error)}{' '}
          <button type="button" className="underline" onClick={() => void list.refetch()}>
            Retry
          </button>
        </p>
      ) : list.data.length === 0 ? (
        <p className="text-sm text-ink-faint">
          No files yet.{canAttach ? ' Attach a Drive file to keep it one click away.' : ''}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.data.map((f) => (
            <AttachedFile key={f.id} file={f} parent={parent} parentId={id} queryKey={queryKey} />
          ))}
        </ul>
      )}

      <DriveFilePickerDialog
        key={picker ?? 'closed'}
        open={picker !== null}
        onOpenChange={(open) => {
          if (!open) setPicker(null);
        }}
        startWithSearch={picker === 'search'}
        attachedIds={attachedIds}
        onPick={(f) => void attach(f)}
        pickingId={picking}
      />
    </section>
  );
}

function AttachedFile({
  file,
  parent,
  parentId,
  queryKey,
}: {
  file: DriveAttachment;
  parent: FilesParent;
  parentId: string;
  queryKey: readonly unknown[];
}) {
  const qc = useQueryClient();
  const detachProject = useDetachProjectFile();
  const detachTask = useDetachTaskFile();
  const pending = detachProject.isPending || detachTask.isPending;

  async function detach() {
    try {
      const vars = { id: parentId, attachmentId: file.id };
      if (parent === 'project') await detachProject.mutateAsync(vars);
      else await detachTask.mutateAsync(vars);
      toast.success(`Removed “${file.name}”`, { description: 'It’s still in your Drive.' });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      await qc.invalidateQueries({ queryKey });
    }
  }

  return (
    <li className="group flex items-center gap-3 rounded-[14px] bg-raised px-3 py-2.5">
      <FileTile mimeType={file.mimeType} name={file.name} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm">{file.name}</div>
        <div className="truncate text-xs text-ink-faint">{fileMeta(file)}</div>
      </div>
      {file.webViewLink && (
        <a
          href={file.webViewLink}
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-0.5 text-xs text-ink-muted underline-offset-4 hover:text-ink hover:underline"
        >
          Open in Drive
          <ArrowUpRight className="size-3" strokeWidth={1.6} aria-hidden />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        className="size-7 shrink-0"
        disabled={pending}
        aria-label={`Remove “${file.name}” (it stays in Drive)`}
        onClick={() => void detach()}
      >
        <X strokeWidth={1.6} aria-hidden />
      </Button>
    </li>
  );
}
