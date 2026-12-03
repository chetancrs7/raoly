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
import type { CalendarEvent, Task } from '@pm/shared';
import { parseISO } from 'date-fns';
import { useState } from 'react';

import { BlockTimeDialog } from './block-time-dialog';
import { TASK_DRAG_PREFIX, UnscheduledTray, useUnscheduledTasks } from './unscheduled-tray';
import { SLOT_DROP_PREFIX, WeekView } from './week-view';

/**
 * Views.html's week with the tray below it: drag a task onto a 30-minute
 * slot (or press its Schedule button) to open the block dialog, prefilled.
 * One DndContext spans both, so drops land.
 */
export function WeekPlanner({ days, events }: { days: Date[]; events: CalendarEvent[] }) {
  const { tasks } = useUnscheduledTasks();
  const [dragging, setDragging] = useState<Task | null>(null);
  const [target, setTarget] = useState<{ task: Task; start?: Date } | null>(null);
  // A few pixels before a drag starts, so clicks on the chip's buttons still work.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const taskOf = (id: string | number) =>
    tasks.find((t) => `${TASK_DRAG_PREFIX}${t.id}` === String(id)) ?? null;

  function onDragStart(e: DragStartEvent) {
    setDragging(taskOf(e.active.id));
  }
  function onDragEnd(e: DragEndEvent) {
    setDragging(null);
    const task = taskOf(e.active.id);
    const over = e.over ? String(e.over.id) : '';
    if (!task || !over.startsWith(SLOT_DROP_PREFIX)) return;
    setTarget({ task, start: parseISO(over.slice(SLOT_DROP_PREFIX.length)) });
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
      <WeekView days={days} events={events} droppable />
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
