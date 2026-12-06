import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { ChatScreen } from '@/components/ai/chat-screen';
import { PageHeader } from '@/components/page-header';

export const metadata: Metadata = { title: 'AI chat' };

/**
 * The chat screen lives in the layout so it stays mounted between /chat and
 * /chat/<id>: a new chat gets its URL while its first reply is streaming.
 * The pages themselves render nothing.
 */
export default function ChatLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="AI chat"
        description="Ask about the Drive files you attached and your tasks. Answers cite their sources; the AI only reads."
      />
      <ChatScreen />
      {children}
    </div>
  );
}
