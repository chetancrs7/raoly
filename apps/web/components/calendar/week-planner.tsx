'use client';

import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { BLOCK_DURATION_MINUTES, type CalendarEvent, type Task } from '@pm/shared';
import { addMinutes, parseISO, startOfDay } from 'date-fns';
import { useState } from 'react';

import { BlockTimeDialog } from './block-time-dialog';
import { MiniCalendar } from './mini-calendar';
import { SlotTaskPicker } from './slot-task-picker';
import { TASK_DRAG_PREFIX, UnscheduledTray, useUnscheduledTasks } from './unscheduled-tray';
import { useBlockAccess, useMoveBlock } from './use-time-blocks';
import { BLOCK_DRAG_PREFIX, HOUR_PX, SLOT_DROP_PREFIX, WeekView } from './week-view';

/** Moved blocks land on a quarter hour. */
const MOVE_SNAP_MINUTES = 15;

/**
 * Views.html's week with the tray below it, in one DndContext, and a mini
 * calendar to its left on wide screens (lg and up) for jumping to a week:
 * - drag a task from the tray onto a slot (or press its button) to open the
 *   block dialog, prefilled;
 * - drag a time block to move it, keeping its length;
 * - stretch a block by its bottom edge to change its length;
 * - click an empty slot to pick a task for it.
 */
export function WeekPlanner({
  days,
  events,
  today,
  miniMonth,
  onMiniMonthChange,
  onPickDay,
}: {
  days: Date[];
  events: CalendarEvent[];
  today: Date;
  miniMonth: Date;
  onMiniMonthChange: (month: Date) => void;
  /** Show the week containing this day. */
  onPickDay: (day: Date) => void;
}) {
  const { tasks } = useUnscheduledTasks();
  const access = useBlockAccess();
  const move = useMoveBlock();
  const [dragging, setDragging] = useState<Task | null>(null);
  const [target, setTarget] = useState<{ task: Task; start?: Date } | null>(null);
  const [pickFor, setPickFor] = useState<Date | null>(null);
  // A few pixels before a drag starts, so clicks (chip buttons, a block's details) still work.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const taskOf = (id: string | number) =>
    tasks.find((t) => `${TASK_DRAG_PREFIX}${t.id}` === String(id)) ?? null;

  function onDragStart(e: DragStartEvent) {
    // Blocks move in place; only tray tasks use the overlay.
    setDragging(taskOf(e.active.id));
  }

  function onDragEnd(e: DragEndEvent) {
    setDragging(null);
    const over = e.over ? String(e.over.id) : '';
    if (!e.over || !over.startsWith(SLOT_DROP_PREFIX)) return;
    const slot = parseISO(over.slice(SLOT_DROP_PREFIX.length));

    if (String(e.active.id).startsWith(BLOCK_DRAG_PREFIX)) {
      const event = (e.active.data.current as { event?: CalendarEvent } | undefined)?.event;
      const top = e.active.rect.current.translated?.top;
      if (!event?.taskId || top === undefined) return;
      // The block's new top, from the slot under the pointer: the day is the
      // slot's, the time its start plus how far below it the block's top is.
      const day = startOfDay(slot);
      const slotMinutes = (slot.getTime() - day.getTime()) / 60_000;
      const raw = slotMinutes + (top - e.over.rect.top) / (HOUR_PX / 60);
      const minutes = Math.max(
        0,
        Math.min(
          24 * 60 - MOVE_SNAP_MINUTES,
          Math.round(raw / MOVE_SNAP_MINUTES) * MOVE_SNAP_MINUTES,
        ),
      );
      const start = addMinutes(day, minutes);
      if (start.getTime() === parseISO(event.startsAt).getTime()) return; // dropped where it was
      void move.run(event.taskId, start, blockLength(event), 'moved');
      return;
    }

    const task = taskOf(e.active.id);
    if (task) setTarget({ task, start: slot });
  }

  return (
    <DndContext
      sensors={sensors}
      // The slot under the pointer, not the one the (wide) chip overlaps most.
      collisionDetection={pointerWithin}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setDragging(null);
      }}
    >
      <div className="flex items-start gap-5">
        {days[0] && (
          <div className="hidden shrink-0 border-r border-divider pr-5 lg:block">
            <MiniCalendar
              weekStart={days[0]}
              today={today}
              month={miniMonth}
              onMonthChange={onMiniMonthChange}
              onPickDay={onPickDay}
            />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <WeekView
            days={days}
            events={events}
            planning={{
              canEdit: access === 'ready',
              onSlotClick: setPickFor,
              onResize: (event, minutes) =>
                event.taskId
                  ? move.run(event.taskId, parseISO(event.startsAt), minutes, 'resized')
                  : Promise.resolve(false),
            }}
          />
        </div>
      </div>
      <UnscheduledTray
        onSchedule={(task) => {
          setTarget({ task });
        }}
      />
      <DragOverlay dropAnimation={null}>
        {dragging && (
          <div className="max-w-64 truncate rounded-[10px] border border-dashed border-[#4F8A63] bg-[#1F3327] px-3 py-2 text-[13px] shadow-lg">
            {dragging.title}
          </div>
        )}
      </DragOverlay>
      {pickFor && (
        <SlotTaskPicker
          slot={pickFor}
          onOpenChange={(open) => {
            if (!open) setPickFor(null);
          }}
          onPick={(task) => {
            setPickFor(null);
            setTarget({ task, start: pickFor });
          }}
        />
      )}
      {target && (
        <BlockTimeDialog
          open
          onOpenChange={(open) => {
            if (!open) setTarget(null);
          }}
          task={target.task}
          defaultStart={target.start}
        />
      )}
    </DndContext>
  );
}

/** A block's length in minutes, kept within what the API takes (edits in Google can stray). */
function blockLength(event: CalendarEvent): number {
  const minutes = (parseISO(event.endsAt).getTime() - parseISO(event.startsAt).getTime()) / 60_000;
  const { min, max, step } = BLOCK_DURATION_MINUTES;
  return Math.max(min, Math.min(max, Math.round(minutes / step) * step));
}
