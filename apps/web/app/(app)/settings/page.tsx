/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 Settings
 *     h2 Notifications, Idle detection, Data & backups
 */

import { ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { PageHeader } from '@/components/page-header';
import { DataExportCard } from '@/components/settings/data-export-card';
import { IdleSettingsCard } from '@/components/settings/idle-settings-card';
import { NotificationsCard } from '@/components/settings/notifications-card';

export const metadata: Metadata = { title: 'Settings' };

const sections = [
  {
    href: '/settings/integrations',
    title: 'Integrations',
    description: 'Connect Google for Calendar, Tasks, Gmail and Drive.',
  },
  {
    href: '/settings/phone',
    title: 'Phone verification',
    description: 'Add a phone number for OTP sign-in.',
  },
  {
    href: '/settings/two-step',
    title: 'Two-step sign-in',
    description: 'Ask for a code from your phone when you sign in.',
  },
  {
    href: '/settings/audit',
    title: 'Audit log',
    description: 'Every change to your time entries, newest first.',
  },
  {
    href: '/settings/status',
    title: 'System status',
    description: 'Database, Redis, background jobs, integrations and AI.',
  },
];

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Notifications, sign-in and preferences." />
      <div className="flex max-w-xl flex-col gap-5">
        <NotificationsCard />
        <IdleSettingsCard />
        <DataExportCard />
      </div>
      <ul className="flex max-w-xl flex-col gap-2">
        {sections.map((s) => (
          <li key={s.href}>
            <Link
              href={s.href}
              className="flex items-center gap-4 rounded-inner border border-border bg-surface px-5 py-4 transition-colors duration-160 ease-raoly hover:bg-raised"
            >
              <span className="flex-1">
                <span className="block text-sm font-medium">{s.title}</span>
                <span className="block text-xs text-ink-muted">{s.description}</span>
              </span>
              <ChevronRight className="size-5 text-ink-faint" strokeWidth={1.6} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
