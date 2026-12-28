'use client';

import { Loader2 } from 'lucide-react';
import { type SubmitEvent, useId, useState } from 'react';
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
import { twoStep } from '@/lib/auth-client';
import { twoStepErrorMessage } from '@/lib/two-step-client';

import { BackupCodes } from './backup-codes';

const TEXT = {
  off: {
    title: 'Turn off two-step sign-in?',
    description: 'Signing in will only take Google or your phone number.',
    button: 'Turn off',
  },
  backup: {
    title: 'New backup codes',
    description: 'You get ten new ones, and the old ones stop working.',
    button: 'Make new codes',
  },
};

/** Both changes take a code, so an unlocked computer isn’t enough to make them. */
export function TwoStepCodeDialog({
  action,
  onClose,
}: {
  action: 'off' | 'backup';
  onClose: () => void;
}) {
  const id = useId();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const text = TEXT[action];

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const entered = code.trim();
    if (!entered || busy) return;
    setBusy(true);
    if (action === 'off') {
      const { error: err } = await twoStep.turnOff(entered);
      if (err) setError(twoStepErrorMessage(err));
      else {
        toast.success('Two-step sign-in is off');
        onClose();
      }
    } else {
      const { data, error: err } = await twoStep.newBackupCodes(entered);
      if (err) setError(twoStepErrorMessage(err));
      else setCodes(data.backupCodes);
    }
    setBusy(false);
  }

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        showCloseButton={!codes}
        onInteractOutside={(e) => {
          if (codes) e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          if (codes) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{codes ? 'Save your backup codes' : text.title}</DialogTitle>
          <DialogDescription>
            {codes ? 'Each works once, and they aren’t shown again.' : text.description}
          </DialogDescription>
        </DialogHeader>
        {codes ? (
          <BackupCodes codes={codes} onDone={onClose} />
        ) : (
          <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-5">
            <Field>
              <FieldLabel htmlFor={id}>Code from the app, or a backup code</FieldLabel>
              <Input
                id={id}
                value={code}
                autoComplete="one-time-code"
                autoCapitalize="off"
                spellCheck={false}
                aria-invalid={error !== null}
                aria-describedby={error ? `${id}-error` : undefined}
                onChange={(e) => {
                  setCode(e.target.value);
                  setError(null);
                }}
              />
              {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
            </Field>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={action === 'off' ? 'destructive' : 'default'}
                disabled={code.trim() === '' || busy}
              >
                {busy && <Loader2 className="animate-spin" aria-hidden />}
                {text.button}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
