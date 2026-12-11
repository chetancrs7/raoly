'use client';

import { LogOut, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { signOut } from '@/lib/auth-client';
import { clearOfflineData } from '@/lib/offline-sync';

export interface SidebarUser {
  name: string;
  email: string;
}

/** The design shows one letter: the first of the name, else of the email. */
function initial(user: SidebarUser) {
  return (user.name.trim() || user.email).charAt(0).toUpperCase();
}

export function UserMenu({ user }: { user: SidebarUser }) {
  const router = useRouter();

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Account and profile"
              className="mt-1 rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Avatar className="size-10 after:hidden">
                {/* Lilac tint, 2px lilac ring, Outfit 500 14px (Sidebar.html). */}
                <AvatarFallback className="border-2 border-lilac bg-lilac-tint font-display text-sm font-medium text-[#E4DEFF]">
                  {initial(user)}
                </AvatarFallback>
              </Avatar>
            </button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={8}>
          Account
        </TooltipContent>
      </Tooltip>

      <DropdownMenuContent side="right" align="end" sideOffset={12} className="w-60">
        <DropdownMenuLabel className="px-2 py-1.5 font-normal">
          {user.name && <div className="truncate text-sm font-medium text-ink">{user.name}</div>}
          <div className="truncate text-xs text-ink-muted">{user.email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <SlidersHorizontal strokeWidth={1.6} aria-hidden /> Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => {
            void signOut().then(async () => {
              await clearOfflineData();
              router.push('/login');
              router.refresh();
            });
          }}
        >
          <LogOut strokeWidth={1.6} aria-hidden /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
