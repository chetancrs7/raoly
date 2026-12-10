'use client';

import {
  Calendar,
  Clock,
  CodeXml,
  Folder,
  LayoutDashboard,
  ListChecks,
  type LucideIcon,
  MessageCircle,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { motion } from 'motion/react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense } from 'react';

import { RailViews } from '@/components/saved-views/rail-views';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

import { useCurrentTimer } from './timer/use-timer';
import { type SidebarUser, UserMenu } from './user-menu';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

// docs/design/screens/Sidebar.html: icon-only rail, no text labels.
const mainNav: NavItem[] = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/projects', label: 'Projects', icon: Folder },
  { href: '/tasks', label: 'Tasks', icon: ListChecks },
  { href: '/time', label: 'Time tracking', icon: Clock },
  { href: '/calendar', label: 'Calendar', icon: Calendar },
  { href: '/search', label: 'Search your docs', icon: Search },
  { href: '/chat', label: 'AI chat', icon: MessageCircle },
  { href: '/github', label: 'GitHub', icon: CodeXml },
];

const settingsNav: NavItem = { href: '/settings', label: 'Settings', icon: SlidersHorizontal };

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

function RailLink({
  item,
  active,
  live = false,
}: {
  item: NavItem;
  active: boolean;
  /** A mint dot: something is running here (the timer on Time tracking). */
  live?: boolean;
}) {
  const { href, label, icon: Icon } = item;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          href={href}
          aria-label={live ? `${label} (timer running)` : label}
          aria-current={active ? 'page' : undefined}
          className={cn(
            'relative flex size-11 shrink-0 items-center justify-center rounded-control transition-colors duration-160 ease-raoly',
            'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            active ? 'text-canvas' : 'text-ink-faint hover:bg-raised hover:text-ink',
          )}
        >
          {active && (
            // The off-white square slides to the newly active item: one shared
            // layoutId, so Motion animates it between positions.
            <motion.span
              layoutId="rail-active"
              aria-hidden
              className="absolute inset-0 rounded-control bg-ink"
              // 240ms (docs/design), no bounce: it lands without wobbling,
              // however fast you click through the rail.
              transition={{ type: 'spring', duration: 0.24, bounce: 0 }}
            />
          )}
          <Icon className="relative size-5" strokeWidth={1.6} aria-hidden />
          {live && (
            <span
              aria-hidden
              className="absolute top-1.5 right-1.5 size-2 animate-pulse rounded-full bg-mint ring-2 ring-surface"
            />
          )}
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {live ? `${label} · timer running` : label}
      </TooltipContent>
    </Tooltip>
  );
}

export function Sidebar({ user }: { user: SidebarUser }) {
  const pathname = usePathname();
  const timerRunning = useCurrentTimer().data?.running === true;

  return (
    <nav
      aria-label="Main"
      className="flex h-full w-16 flex-col items-center gap-2 rounded-card border border-border bg-surface py-4"
    >
      <Link
        href="/"
        aria-label="Raoly home"
        className="mb-3 flex size-11 shrink-0 items-center justify-center rounded-control bg-canvas"
      >
        <Image
          src="/brand/raoly-mark.png"
          alt="Raoly"
          width={26}
          height={32}
          priority
          className="h-8 w-[26px] object-contain"
        />
      </Link>

      {mainNav.map((item) => (
        <RailLink
          key={item.href}
          item={item}
          active={isActive(pathname, item.href)}
          live={item.href === '/time' && timerRunning}
        />
      ))}

      {/* Pinned saved views; they read the URL, so they render on the client. */}
      <Suspense fallback={null}>
        <RailViews />
      </Suspense>

      <div className="min-h-6 flex-1" />

      <RailLink item={settingsNav} active={isActive(pathname, settingsNav.href)} />
      <UserMenu user={user} />
    </nav>
  );
}
