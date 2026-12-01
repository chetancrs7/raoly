'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { zCreateProjectInput } from '@pm/shared';
import { Check } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

import { PROJECT_COLORS } from './project-dot';

const { name, description, color } = zCreateProjectInput.shape;

/** Largest budget the API accepts (budgetMinutes ≤ 1,000,000). */
const MAX_BUDGET_HOURS = Math.floor(1_000_000 / 60);

/**
 * The form edits hours; the API stores minutes. Name, description and colour
 * reuse the @pm/shared field schemas, so the client checks exactly what the
 * API validates.
 */
export const projectFormSchema = z.object({
  name,
  description,
  color,
  budgetHours: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d+(\.\d+)?$/.test(v), 'Enter hours, e.g. 12 or 7.5')
    .refine((v) => v === '' || Number(v) <= MAX_BUDGET_HOURS, {
      error: `At most ${String(MAX_BUDGET_HOURS)} hours`,
    }),
  status: z.enum(['active', 'completed']).optional(),
});
export type ProjectFormInput = z.input<typeof projectFormSchema>;
export type ProjectFormValues = z.output<typeof projectFormSchema>;

/** '' → undefined (no budget); hours → whole minutes. */
export function budgetHoursToMinutes(hours: string): number | undefined {
  return hours === '' ? undefined : Math.round(Number(hours) * 60);
}

/**
 * Readable messages for the shared schema's checks. The rules stay in
 * @pm/shared; only the wording changes. Unlisted issues keep Zod's message.
 */
const friendlyError: z.core.$ZodErrorMap = (issue) => {
  const field = issue.path?.[0];
  if (field === 'name') {
    if (issue.code === 'too_small') return 'Give the project a name';
    if (issue.code === 'too_big') return 'Keep the name under 120 characters';
  }
  if (field === 'description' && issue.code === 'too_big') {
    return 'Keep the description under 2,000 characters';
  }
  return undefined;
};

export function useProjectForm(defaultValues: ProjectFormInput) {
  return useForm<ProjectFormInput, unknown, ProjectFormValues>({
    resolver: zodResolver(projectFormSchema, { error: friendlyError }),
    defaultValues,
  });
}

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
] as const;

/**
 * Name, description, colour and budget (plus status when editing). The parent
 * owns the <form> element, the submit handler and the buttons.
 */
export function ProjectFormFields({
  form,
  idPrefix,
  showStatus = false,
  budgetHint,
}: {
  form: ReturnType<typeof useProjectForm>;
  idPrefix: string;
  showStatus?: boolean;
  budgetHint?: string;
}) {
  const {
    register,
    control,
    formState: { errors },
  } = form;
  const id = (field: string) => `${idPrefix}-${field}`;

  return (
    <div className="flex flex-col gap-5">
      <Field data-invalid={Boolean(errors.name)}>
        <FieldLabel htmlFor={id('name')}>Name</FieldLabel>
        <Input
          id={id('name')}
          autoFocus
          placeholder="Website redesign"
          aria-invalid={Boolean(errors.name)}
          {...register('name')}
        />
        <FieldError errors={[errors.name]} />
      </Field>

      <Field data-invalid={Boolean(errors.description)}>
        <FieldLabel htmlFor={id('description')}>
          Description <span className="font-normal text-ink-faint">(optional)</span>
        </FieldLabel>
        <Textarea
          id={id('description')}
          rows={3}
          placeholder="What is this project about?"
          aria-invalid={Boolean(errors.description)}
          {...register('description')}
        />
        <FieldError errors={[errors.description]} />
      </Field>

      <Controller
        control={control}
        name="color"
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel id={id('color')}>Colour</FieldLabel>
            <div role="radiogroup" aria-labelledby={id('color')} className="flex flex-wrap gap-2">
              {PROJECT_COLORS.map((c) => {
                const selected = field.value?.toLowerCase() === c.value.toLowerCase();
                return (
                  <button
                    key={c.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={c.name}
                    onClick={() => {
                      field.onChange(c.value);
                    }}
                    className={cn(
                      'flex size-11 items-center justify-center rounded-control border transition-colors duration-160 ease-raoly',
                      'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                      selected ? 'border-ink bg-raised' : 'border-border-strong hover:bg-raised',
                    )}
                  >
                    <span
                      aria-hidden
                      className="flex size-5 items-center justify-center rounded-full"
                      style={{ backgroundColor: c.value }}
                    >
                      {selected && <Check className="size-3.5 text-canvas" strokeWidth={2.5} />}
                    </span>
                  </button>
                );
              })}
            </div>
            <FieldError errors={[fieldState.error]} />
          </Field>
        )}
      />

      <Field data-invalid={Boolean(errors.budgetHours)}>
        <FieldLabel htmlFor={id('budget')}>
          Budget <span className="font-normal text-ink-faint">(hours, optional)</span>
        </FieldLabel>
        <Input
          id={id('budget')}
          inputMode="decimal"
          placeholder="40"
          className="max-w-40"
          aria-invalid={Boolean(errors.budgetHours)}
          {...register('budgetHours')}
        />
        {budgetHint && <FieldDescription>{budgetHint}</FieldDescription>}
        <FieldError errors={[errors.budgetHours]} />
      </Field>

      {showStatus && (
        <Controller
          control={control}
          name="status"
          render={({ field }) => (
            <Field>
              <FieldLabel id={id('status')}>Status</FieldLabel>
              <SegmentedControl
                aria-label="Status"
                value={field.value ?? 'active'}
                onValueChange={field.onChange}
                options={STATUS_OPTIONS}
                className="w-fit"
              />
            </Field>
          )}
        />
      )}
    </div>
  );
}
