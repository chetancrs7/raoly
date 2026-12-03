'use client';

import { useSendTestEmail } from '@pm/api-client';
import { Loader2, Send } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { getErrorMessage } from '@/lib/api-error';

/** Integrations → Gmail card: send yourself a test email, to check sending works end to end. */
export function SendTestEmailButton({ to }: { to: string }) {
  const send = useSendTestEmail();

  async function onClick() {
    try {
      await send.mutateAsync({ data: { to } });
      toast.success(`Test email sent to ${to}`, {
        description: 'It should arrive in a few seconds (check Spam the first time).',
        duration: 6000,
      });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <Button variant="secondary" size="sm" disabled={send.isPending} onClick={() => void onClick()}>
      {send.isPending ? (
        <Loader2 className="animate-spin" aria-hidden />
      ) : (
        <Send strokeWidth={1.6} aria-hidden />
      )}
      {send.isPending ? 'Sending…' : 'Send test email'}
    </Button>
  );
}
