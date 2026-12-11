/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 Good morning/afternoon/evening, {name}
 *     h2 one per widget: Timer, Today, Due today, Calendar, Prepare for,
 *        Project health, Coming up, Recent activity, Tracked time, Commit
 *        activity, When you work
 */

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { Dashboard } from '@/components/dashboard/dashboard';
import { getServerSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Dashboard' };

/**
 * docs/design Main.html: the header, then the widgets in the order you
 * saved (Customize), the default being Main.html's: the timer and Today,
 * Due today beside the Calendar and the right-column cards, then the
 * patterns band. Every widget loads, fails and retries on its own; the
 * registry (components/dashboard/widget-registry.tsx) says what each renders.
 */
export default async function DashboardPage() {
  // Shared with the (app) layout's call (React cache), so no extra request.
  const session = await getServerSession();
  if (!session) redirect('/login');

  return <Dashboard name={session.user.name} />;
}
