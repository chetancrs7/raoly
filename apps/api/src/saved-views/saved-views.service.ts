import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  ApiError,
  CreateSavedViewInput,
  SavedView,
  SavedViewList,
  SavedViewRoute,
  UpdateSavedViewInput,
} from '@pm/shared';

import { PG_UNIQUE_VIOLATION, pgErrorCode } from '../common/db/pg-error';
import { SavedViewsRepository } from './saved-views.repository';

/**
 * Saved views: named URL filters for a page. They only store params; loading
 * one is a navigation, so nothing here touches tasks or time entries.
 */
@Injectable()
export class SavedViewsService {
  constructor(private readonly repo: SavedViewsRepository) {}

  async list(userId: string, route?: SavedViewRoute): Promise<SavedViewList> {
    return { items: await this.repo.list(userId, route) };
  }

  /** 409 if the page already has a view with this name. */
  async create(userId: string, input: CreateSavedViewInput): Promise<SavedView> {
    try {
      return await this.repo.create(userId, input);
    } catch (err) {
      throw asConflict(err, input.name);
    }
  }

  /** 404 if missing or not yours; 409 when renamed to a name the page already uses. */
  async update(userId: string, id: string, input: UpdateSavedViewInput): Promise<SavedView> {
    let view: SavedView | null;
    try {
      view = await this.repo.update(userId, id, input);
    } catch (err) {
      throw asConflict(err, input.name);
    }
    if (!view) throw notFound();
    return view;
  }

  /** No confirmation step: a view is a preference, and saving it again restores it. */
  async delete(userId: string, id: string): Promise<void> {
    if (!(await this.repo.delete(userId, id))) throw notFound();
  }
}

/** A unique violation becomes a 409 on `name`; anything else is rethrown as is. */
function asConflict(err: unknown, name: string | undefined): unknown {
  if (pgErrorCode(err) !== PG_UNIQUE_VIOLATION) return err;
  return new ConflictException({
    error: {
      code: 'CONFLICT',
      message: `A view named “${name ?? ''}” already exists`,
      details: { name: ['That name is already used on this page'] },
    },
  } satisfies ApiError);
}

function notFound(): NotFoundException {
  return new NotFoundException({
    error: { code: 'NOT_FOUND', message: 'Saved view not found' },
  } satisfies ApiError);
}
