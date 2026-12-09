import { BadRequestException, Injectable } from '@nestjs/common';
import {
  type ApiError,
  DASHBOARD_WIDGET_IDS,
  type DashboardLayout,
  type DashboardWidget,
  type DashboardWidgetId,
  DEFAULT_DASHBOARD_LAYOUT,
  type PutDashboardLayoutInput,
} from '@pm/shared';

import { DashboardLayoutRepository, type StoredLayout } from './dashboard-layout.repository';

const KNOWN = new Set<string>(DASHBOARD_WIDGET_IDS);

/**
 * The dashboard's layout: which widgets show, in what order. Saved per
 * user; always returned reconciled against today's widget list.
 */
@Injectable()
export class DashboardLayoutService {
  constructor(private readonly repo: DashboardLayoutRepository) {}

  /** The saved layout, reconciled; the default if nothing is saved. */
  async get(userId: string): Promise<DashboardLayout> {
    return reconcile(await this.repo.findByUserId(userId));
  }

  /**
   * Replaces the layout. Every widget exactly once: a duplicate or a
   * missing widget is a 400 (unknown ids never get past the Zod enum).
   */
  async set(userId: string, input: PutDashboardLayoutInput): Promise<DashboardLayout> {
    const seen = new Set<string>();
    for (const { id } of input.widgets) {
      if (seen.has(id)) throw invalid(`Duplicate widget: ${id}`, { duplicate: id });
      seen.add(id);
    }
    const missing = DASHBOARD_WIDGET_IDS.filter((id) => !seen.has(id));
    if (missing.length > 0) {
      throw invalid(`Missing widgets: ${missing.join(', ')}`, { missing });
    }
    // Defensive: the body is parsed against the enum, so this never trips.
    const unknown = [...seen].filter((id) => !KNOWN.has(id));
    if (unknown.length > 0) {
      throw invalid(`Unknown widgets: ${unknown.join(', ')}`, { unknown });
    }

    const layout: DashboardLayout = {
      widgets: input.widgets.map(({ id, visible }) => ({ id, visible })),
    };
    await this.repo.upsert(userId, layout);
    return layout;
  }

  /**
   * Back to the default by deleting the saved layout, not by saving the
   * default: "no row" keeps meaning "whatever the default is", so widgets
   * added later still appear.
   */
  async reset(userId: string): Promise<DashboardLayout> {
    await this.repo.delete(userId);
    return reconcile(null);
  }
}

/**
 * A saved layout against today's widgets: ids no longer in the list (and
 * repeats) are dropped, the rest keep their order and visibility, and
 * widgets added since it was saved are appended, visible. Nothing saved →
 * the default.
 */
export function reconcile(saved: StoredLayout | null): DashboardLayout {
  if (!saved) return { widgets: DEFAULT_DASHBOARD_LAYOUT.widgets.map((w) => ({ ...w })) };

  const seen = new Set<string>();
  const widgets: DashboardWidget[] = [];
  for (const w of saved.widgets) {
    if (!KNOWN.has(w.id) || seen.has(w.id)) continue;
    seen.add(w.id);
    widgets.push({ id: w.id as DashboardWidgetId, visible: w.visible });
  }
  for (const id of DASHBOARD_WIDGET_IDS) {
    if (!seen.has(id)) widgets.push({ id, visible: true });
  }
  return { widgets };
}

function invalid(message: string, details: Record<string, unknown>): BadRequestException {
  return new BadRequestException({
    error: { code: 'VALIDATION_ERROR', message, details },
  } satisfies ApiError);
}
