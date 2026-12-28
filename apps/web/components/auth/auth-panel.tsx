'use client';

import { usePathname } from 'next/navigation';

import { AuthHero } from './auth-hero';
import { FocusPanel } from './focus-panel';

/** Sign in and Register show the app; the code page shows a focus session. */
export function AuthPanel() {
  return usePathname().startsWith('/login/') ? <FocusPanel /> : <AuthHero />;
}
