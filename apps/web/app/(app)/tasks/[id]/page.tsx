/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 {task title}
 *     h2 Description, Checklist, Files from Google Drive, Activity
 *     h2 Details, Connections (side column)
 */

import type { Metadata } from 'next';

import { TaskDetail } from '@/components/tasks/task-detail';

export const metadata: Metadata = { title: 'Task' };

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TaskDetail id={id} />;
}
