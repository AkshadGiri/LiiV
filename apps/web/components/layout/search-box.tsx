'use client';

import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';

/** Searches the whole timeline by title. */
export function SearchBox() {
  const router = useRouter();
  return (
    <form
      role="search"
      className="relative w-full max-w-xs"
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
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted"
        aria-hidden
      />
      <input
        type="search"
        name="search"
        aria-label="Search activities"
        placeholder="Search activities"
        maxLength={100}
        className="h-8 w-full rounded-md border bg-surface pr-3 pl-8 placeholder:text-muted"
      />
    </form>
  );
}
