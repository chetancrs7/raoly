import { BackLink } from '@/components/auth/auth-card';
import { cn } from '@/lib/utils';

const STEPS = 3;

/** "Step 2 of 3" with its bars, and the way back. */
export function SetupProgress({ step, back }: { step: 1 | 2 | 3; back?: string }) {
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex min-h-[27px] items-center justify-between">
        {back ? <BackLink href={back}>Back</BackLink> : <span />}
        <span className="text-[13px] text-ink-faint">
          Step {step} of {STEPS}
        </span>
      </div>
      <div aria-hidden className="flex gap-1.5">
        {Array.from({ length: STEPS }, (_, i) => (
          <span
            key={i}
            className={cn('h-1 flex-1 rounded-full', i < step ? 'bg-mint' : 'bg-accent')}
          />
        ))}
      </div>
    </div>
  );
}
