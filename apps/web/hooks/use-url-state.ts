'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

/** Filters live in the URL, so views can be bookmarked and survive a reload. */
export function useUrlState() {
  const params = useSearchParams();
  const pathname = usePathname();
  const update = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params);
      for (const [key, value] of Object.entries(patch)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      const query = next.toString();
      // Next.js keeps useSearchParams in sync with the History API without a server round trip.
      window.history.replaceState(null, '', query ? `${pathname}?${query}` : pathname);
    },
    [params, pathname],
  );
  return { params, update };
}
