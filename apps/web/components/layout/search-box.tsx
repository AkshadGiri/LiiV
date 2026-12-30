'use client';

import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';

/** Searches the whole timeline by title. */
export function SearchBox() {
  const router = useRouter();
  return (
    <form
      role="search"
      className="relative w-full max-w-sm"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const search = (new FormData(form).get('search') as string).trim();
        if (!search) return;
        router.push(`/activity?${new URLSearchParams({ search }).toString()}`);
        form.reset();
      }}
    >
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
        aria-hidden
      />
      <input
        type="search"
        name="search"
        aria-label="Search activities"
        placeholder="Search activities"
        maxLength={100}
        className="h-9 w-full rounded-md border bg-surface pr-3 pl-9 transition-colors duration-150 placeholder:text-muted hover:border-control/60 focus:border-accent"
      />
    </form>
  );
}
