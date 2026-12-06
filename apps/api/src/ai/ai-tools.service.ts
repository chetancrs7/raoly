import { Injectable } from '@nestjs/common';
import type { Task } from '@pm/shared';
import { tool } from 'ai';
import { z } from 'zod';

import { ProjectsService } from '../projects';
import { TasksService } from '../tasks';

export const AI_TOOL_NAMES = ['getOverdueTasks', 'searchTasks'] as const;

/**
 * The chat's tools: two narrow, read-only lookups over the user's own tasks,
 * through the same services as the API (so the same user scoping). Nothing
 * here writes. Add tools one at a time, when the model is seen to need one.
 */
@Injectable()
export class AiToolsService {
  constructor(
    private readonly tasks: TasksService,
    private readonly projects: ProjectsService,
  ) {}

  build(userId: string) {
    const projectNames = async () => {
      const { items } = await this.projects.list(userId, {}, 1, 100);
      return items;
    };
    const describe = (t: Task, names: Map<string, string>) => ({
      title: t.title,
      project: names.get(t.projectId) ?? null,
      status: t.status,
      priority: t.priority,
      dueAt: t.dueAt,
    });

    return {
      getOverdueTasks: tool({
        description:
          'The user’s overdue tasks: due in the past and not done or cancelled, most urgent first. Use it for questions about overdue or late work.',
        inputSchema: z.object({
          projectName: z
            .string()
            .max(100)
            .optional()
            .describe('Only tasks in the project whose name contains this text'),
          limit: z
            .number()
            .int()
            .min(1)
            .max(20)
            .optional()
            .describe('At most this many (default 10)'),
        }),
        execute: async ({ projectName, limit }) => {
          const projects = await projectNames();
          const names = new Map(projects.map((p) => [p.id, p.name]));
          const match = projectName
            ? projects.find((p) => p.name.toLowerCase().includes(projectName.toLowerCase()))
            : undefined;
          if (projectName && !match)
            return { count: 0, tasks: [], note: 'No project by that name' };
          const { items, total } = await this.tasks.list(
            userId,
            { overdueOnly: true, projectId: match?.id },
            1,
            limit ?? 10,
          );
          return { count: total, tasks: items.map((t) => describe(t, names)) };
        },
      }),

      searchTasks: tool({
        description:
          'Find the user’s tasks whose title contains a keyword, open or done. Use it for “do I have a task about X”.',
        inputSchema: z.object({
          query: z.string().min(1).max(100).describe('A word or phrase from the task title'),
          limit: z
            .number()
            .int()
            .min(1)
            .max(10)
            .optional()
            .describe('At most this many (default 5)'),
        }),
        execute: async ({ query, limit }) => {
          const [projects, { items, total }] = await Promise.all([
            projectNames(),
            this.tasks.list(userId, { search: query }, 1, limit ?? 5),
          ]);
          const names = new Map(projects.map((p) => [p.id, p.name]));
          return { count: total, tasks: items.map((t) => describe(t, names)) };
        },
      }),
    };
  }
}
