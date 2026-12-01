'use client';

import { useListTasks } from '@pm/api-client';

import { NativeSelect } from '@/components/ui/native-select';
import { isClosed, nestTasks } from '@/lib/tasks';
import { cn } from '@/lib/utils';

/**
 * Pick an optional task of one project (Time.html's "Task (optional)"
 * select). Open tasks only, subtasks indented under their parent with "↳",
 * so there is one list to scan instead of parent-then-child.
 */
export function TaskSelect({
  id,
  projectId,
  value,
  onChange,
  className,
}: {
  id?: string;
  projectId: string;
  value: string;
  onChange: (taskId: string) => void;
  className?: string;
}) {
  const tasks = useListTasks(
    { projectId, pageSize: 100 },
    { query: { enabled: projectId !== '' } },
  );
  const rows = nestTasks((tasks.data?.items ?? []).filter((t) => !isClosed(t) || t.id === value));

  return (
    <NativeSelect
      id={id}
      value={value}
      onChange={(e) => {
        onChange(e.target.value);
      }}
      disabled={projectId === '' || tasks.isPending}
      className={cn('min-w-56', className)}
    >
      <option value="">{tasks.isPending && projectId ? 'Loading…' : 'No task'}</option>
      {rows.flatMap(({ task, subtasks }) => [
        <option key={task.id} value={task.id}>
          {task.title}
        </option>,
        ...subtasks.map((s) => (
          <option key={s.id} value={s.id}>
            {`  ↳ ${s.title}`}
          </option>
        )),
      ])}
    </NativeSelect>
  );
}
