'use client';

import { visiblePoll } from '@/lib/visible-poll';
import { useEffect } from 'react';
import { useRouter } from '@/i18n/routing';

/** Silently re-fetches the changelog server component every 30 seconds */
export function ChangelogAutoRefresh() {
  const router = useRouter();

  useEffect(() => {
    return visiblePoll(() => router.refresh(), 30000);
  }, [router]);

  return null;
}
