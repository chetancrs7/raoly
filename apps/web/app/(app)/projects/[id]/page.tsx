/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   (project panel: h2 Projects, in its own <aside>)
 *   h1 {project name}
 *     h2 the active tab's sections
 */

import type { Metadata } from 'next';

import { ProjectDetail } from '@/components/projects/project-detail';

export const metadata: Metadata = { title: 'Project' };

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProjectDetail id={id} />;
}
