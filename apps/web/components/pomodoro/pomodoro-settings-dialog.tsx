'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { type PomodoroSettings, writeSettings, zPomodoroSettings } from '@/lib/pomodoro';
import { cn } from '@/lib/utils';

const PRESETS = [
  { work: 25, rest: 5 },
  { work: 50, rest: 10 },
] as const;

/** Work and break lengths, saved in this browser. */
export function PomodoroSettingsDialog({
  open,
  onOpenChange,
  settings,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: PomodoroSettings;
}) {
  const [work, setWork] = useState(String(settings.workMinutes));
  const [rest, setRest] = useState(String(settings.breakMinutes));

  useEffect(() => {
    if (!open) return;
    setWork(String(settings.workMinutes));
    setRest(String(settings.breakMinutes));
  }, [open, settings]);

  const parsed = zPomodoroSettings.safeParse({
    workMinutes: Number(work),
    breakMinutes: Number(rest),
  });
  const workError =
    parsed.success || !parsed.error.issues.some((i) => i.path[0] === 'workMinutes')
      ? undefined
      : 'Whole minutes, 1 to 120';
  const restError =
    parsed.success || !parsed.error.issues.some((i) => i.path[0] === 'breakMinutes')
      ? undefined
      : 'Whole minutes, 1 to 60';

  function onSave() {
    if (!parsed.success) return;
    writeSettings(parsed.data);
    toast.success(
      `${String(parsed.data.workMinutes)} min focus, ${String(parsed.data.breakMinutes)} min break`,
    );
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Pomodoro settings</DialogTitle>
          <DialogDescription>Changes apply from the next pomodoro.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
          className="flex flex-col gap-5"
        >
          <div className="grid grid-cols-2 gap-4">
            <Field data-invalid={Boolean(workError)}>
              <FieldLabel htmlFor="pomodoro-work">Focus (min)</FieldLabel>
              <Input
                id="pomodoro-work"
                type="number"
                inputMode="numeric"
                min={1}
                max={120}
                value={work}
                aria-invalid={Boolean(workError)}
                onChange={(e) => {
                  setWork(e.target.value);
                }}
              />
              <FieldError>{workError}</FieldError>
            </Field>
            <Field data-invalid={Boolean(restError)}>
              <FieldLabel htmlFor="pomodoro-break">Break (min)</FieldLabel>
              <Input
                id="pomodoro-break"
                type="number"
                inputMode="numeric"
                min={1}
                max={60}
                value={rest}
                aria-invalid={Boolean(restError)}
                onChange={(e) => {
                  setRest(e.target.value);
                }}
              />
              <FieldError>{restError}</FieldError>
            </Field>
          </div>
          <div className="flex gap-2" role="group" aria-label="Presets">
            {PRESETS.map((p) => {
              const on = work === String(p.work) && rest === String(p.rest);
              return (
                <button
                  key={p.work}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setWork(String(p.work));
                    setRest(String(p.rest));
                  }}
                  className={cn(
                    'h-9 rounded-full border px-4 text-[13px] font-medium transition-colors duration-160 ease-raoly outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    on
                      ? 'border-ink bg-ink text-canvas'
                      : 'border-border-strong text-ink-muted hover:text-ink',
                  )}
                >
                  {p.work} / {p.rest}
                </button>
              );
            })}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                onOpenChange(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!parsed.success}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
