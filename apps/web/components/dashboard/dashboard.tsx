'use client';

import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  getGetDashboardLayoutQueryKey,
  useGetDashboardLayout,
  usePostDashboardLayoutReset,
  usePutDashboardLayout,
} from '@pm/api-client';
import {
  type DashboardLayout,
  type DashboardWidget,
  type DashboardWidgetId,
  DEFAULT_DASHBOARD_LAYOUT,
} from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, GripVertical, LayoutDashboard, RotateCcw } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { toast } from 'sonner';

import { itemVariants, listVariants } from '@/components/motion/stagger';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import { DashboardHeader } from './dashboard-header';
import { WIDGET_REGISTRY } from './widget-registry';

/**
 * The dashboard: the header, then the widgets in your saved order (the
 * default is Main.html's), each at its fixed width in one wrapping flow.
 * Customize turns on edit mode: drag a widget (or its handle, with the
 * keyboard) to move it, the eye hides or shows it, then Save, Cancel or
 * Reset. The layout is saved per user, so it follows you across devices.
 */
export function Dashboard({ name }: { name: string }) {
  const qc = useQueryClient();
  const layout = useGetDashboardLayout();
  const put = usePutDashboardLayout();
  const reset = usePostDashboardLayoutReset();
  const [draft, setDraft] = useState<DashboardWidget[] | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // If the layout can't load, the default still gives a working dashboard.
  const saved = layout.data?.widgets ?? (layout.isError ? DEFAULT_DASHBOARD_LAYOUT.widgets : null);
  const editing = draft !== null;
  const widgets = draft ?? saved ?? [];
  const dirty = editing && JSON.stringify(draft) !== JSON.stringify(saved);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function setSaved(next: DashboardLayout) {
    qc.setQueryData(getGetDashboardLayoutQueryKey(), next);
    void qc.invalidateQueries({ queryKey: getGetDashboardLayoutQueryKey() });
  }

  async function save() {
    if (!draft) return;
    try {
      setSaved(await put.mutateAsync({ data: { widgets: draft } }));
      setDraft(null);
      toast.success('Dashboard layout saved');
    } catch (err) {
      toast.error(`Couldn’t save the layout. ${getErrorMessage(err)}`);
    }
  }

  async function resetToDefault() {
    try {
      const fresh = await reset.mutateAsync();
      setSaved(fresh);
      setDraft(fresh.widgets.map((w) => ({ ...w })));
      setConfirmReset(false);
      toast.success('Layout reset to default');
    } catch (err) {
      toast.error(`Couldn’t reset the layout. ${getErrorMessage(err)}`);
    }
  }

  function toggleVisible(id: DashboardWidgetId) {
    setDraft((prev) => prev?.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w)) ?? prev);
  }

  function onDragEnd(e: DragEndEvent) {
    const over = e.over;
    if (!over) return;
    setDraft((prev) => {
      if (!prev) return prev;
      const from = prev.findIndex((w) => w.id === e.active.id);
      const to = prev.findIndex((w) => w.id === over.id);
      return from === -1 || to === -1 || from === to ? prev : arrayMove(prev, from, to);
    });
  }

  const shown = widgets.filter((w) => w.visible);

  return (
    <>
      <DashboardHeader
        name={name}
        onCustomize={
          editing || !saved
            ? undefined
            : () => {
                setDraft(saved.map((w) => ({ ...w })));
              }
        }
      />

      {editing && (
        <div
          role="toolbar"
          aria-label="Customize dashboard"
          className="sticky top-3 z-30 flex flex-wrap items-center gap-3 rounded-card border border-border-strong bg-raised/95 px-4 py-3 backdrop-blur"
        >
          <div className="min-w-0 flex-[1_1_260px]">
            <p className="text-sm font-medium">Customize dashboard</p>
            <p className="text-xs text-ink-muted">
              Drag a widget to move it. The eye hides or shows it.
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            disabled={reset.isPending}
            onClick={() => {
              setConfirmReset(true);
            }}
          >
            <RotateCcw strokeWidth={1.6} aria-hidden /> Reset
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={put.isPending}
            onClick={() => {
              setDraft(null);
            }}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={!dirty || put.isPending}
            onClick={() => {
              void save();
            }}
          >
            {put.isPending ? 'Saving…' : 'Save'}
          </Button>
        </div>
      )}

      {!saved ? (
        <LayoutSkeleton />
      ) : editing ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={widgets.map((w) => w.id)} strategy={rectSortingStrategy}>
            <div className="flex flex-wrap items-stretch gap-5">
              {widgets.map((w) => (
                <EditableWidget
                  key={w.id}
                  widget={w}
                  onToggleVisible={() => {
                    toggleVisible(w.id);
                  }}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      ) : shown.length === 0 ? (
        <AllHidden
          onCustomize={() => {
            setDraft(saved.map((w) => ({ ...w })));
          }}
        />
      ) : (
        // View mode only: in edit mode dnd-kit owns each widget's transform.
        <motion.div
          initial="hidden"
          animate="visible"
          variants={listVariants}
          className="flex flex-wrap items-stretch gap-5"
        >
          {shown.map((w, i) => {
            const { width, Component } = WIDGET_REGISTRY[w.id];
            return (
              <motion.div
                key={w.id}
                custom={i}
                variants={itemVariants}
                className={cn('flex min-w-0 *:min-w-0 *:flex-1', width)}
              >
                <Component />
              </motion.div>
            );
          })}
        </motion.div>
      )}

      <AlertDialog open={confirmReset} onOpenChange={setConfirmReset}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset the dashboard?</AlertDialogTitle>
            <AlertDialogDescription>
              Every widget goes back to its original place and is shown again. Your saved layout is
              deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant="ghost">Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={reset.isPending}
              onClick={(e) => {
                e.preventDefault();
                void resetToDefault();
              }}
            >
              {reset.isPending ? 'Resetting…' : 'Reset'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/**
 * A widget in edit mode: a bar with its name (the keyboard handle) and the
 * eye, over the widget itself, which can't be clicked while editing. Drag it
 * from anywhere; hidden widgets stay here, faded, so they can come back.
 */
function EditableWidget({
  widget,
  onToggleVisible,
}: {
  widget: DashboardWidget;
  onToggleVisible: () => void;
}) {
  const { label, width, Component } = WIDGET_REGISTRY[widget.id];
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: widget.id });

  return (
    <div
      ref={setNodeRef}
      // Translate only: widgets differ in size, and scaling one into
      // another's slot would squash it mid-drag.
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        'flex min-w-0 cursor-grab flex-col gap-2 rounded-card outline-1 outline-offset-4 outline-border-strong outline-dashed active:cursor-grabbing',
        width,
        isDragging && 'relative z-20 outline-ink-muted',
      )}
      {...listeners}
    >
      <div className="flex h-8 items-center gap-2 rounded-[10px] bg-raised px-2 text-[13px]">
        <button
          ref={setActivatorNodeRef}
          type="button"
          {...attributes}
          aria-label={`Move ${label}`}
          className="flex min-w-0 flex-1 touch-none items-center gap-1.5 rounded-[8px] px-1 text-left text-ink-soft outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <GripVertical className="size-4 shrink-0 text-ink-faint" strokeWidth={1.6} aria-hidden />
          <span className="truncate">{label}</span>
          {!widget.visible && <span className="shrink-0 text-xs text-ink-faint">· Hidden</span>}
        </button>
        <button
          type="button"
          aria-pressed={!widget.visible}
          aria-label={widget.visible ? `Hide ${label}` : `Show ${label}`}
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onKeyDown={(e) => {
            // Space and Enter toggle here; they must not pick the widget up.
            e.stopPropagation();
          }}
          onClick={onToggleVisible}
          className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-ink-muted transition-colors duration-160 ease-raoly outline-none hover:bg-inner-card hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
        >
          {widget.visible ? (
            <Eye className="size-4" strokeWidth={1.6} aria-hidden />
          ) : (
            <EyeOff className="size-4" strokeWidth={1.6} aria-hidden />
          )}
        </button>
      </div>
      <div
        inert
        className={cn(
          'pointer-events-none flex min-w-0 flex-1 select-none *:min-w-0 *:flex-1',
          !widget.visible && 'opacity-50',
        )}
      >
        <Component />
      </div>
    </div>
  );
}

function LayoutSkeleton() {
  return (
    <div aria-busy className="flex flex-wrap gap-5">
      {DEFAULT_DASHBOARD_LAYOUT.widgets.slice(0, 4).map((w) => (
        <Skeleton
          key={w.id}
          className={cn('h-[220px] rounded-card', WIDGET_REGISTRY[w.id].width)}
        />
      ))}
    </div>
  );
}

function AllHidden({ onCustomize }: { onCustomize: () => void }) {
  return (
    <section className="flex flex-col items-center gap-3 rounded-card border border-border bg-surface px-5 py-12 text-center">
      <LayoutDashboard className="size-8 text-ink-faint" strokeWidth={1.4} aria-hidden />
      <h2 className="font-display text-lg font-medium">Every widget is hidden</h2>
      <p className="max-w-xs text-[13px] text-ink-muted">
        Customize the dashboard to bring some back.
      </p>
      <Button variant="secondary" size="sm" onClick={onCustomize}>
        Customize
      </Button>
    </section>
  );
}
