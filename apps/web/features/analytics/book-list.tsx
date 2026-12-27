'use client';

import type { BookProgress } from '@liiv/shared';
import { useQuery } from '@tanstack/react-query';
import { LoadError, Panel } from '@/components/ui/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { api, errorMessage } from '@/lib/api';
import { formatNumber } from '@/lib/format';

const STATUS = { READING: 'Reading', FINISHED: 'Finished', PLANNED: 'Planned' } as const;

export function BookList() {
  const books = useQuery({ queryKey: ['books'], queryFn: () => api<BookProgress[]>('/books') });
  return (
    <Panel title="Books">
      {books.isPending ? (
        <Skeleton className="h-24" />
      ) : books.isError ? (
        <LoadError message={errorMessage(books.error)} onRetry={() => void books.refetch()} />
      ) : books.data.length === 0 ? (
        <p className="text-muted">Books appear here when you record a reading session.</p>
      ) : (
        <ul className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {books.data.map((book) => (
            <BookRow key={book.id} book={book} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function BookRow({ book }: { book: BookProgress }) {
  const { title, author, status, totalPages, pagesRead } = book;
  // Rereading can add up to more pages than the book has.
  const percent = totalPages ? Math.min(100, Math.round((pagesRead / totalPages) * 100)) : null;
  return (
    <li>
      <div className="flex justify-between gap-4">
        <p className="truncate font-medium">{title}</p>
        <span className="shrink-0 text-xs text-muted">{STATUS[status]}</span>
      </div>
      <p className="truncate text-xs text-muted">{author || 'Unknown author'}</p>
      {percent !== null && (
        <div
          role="progressbar"
          aria-label={`Progress in ${title}`}
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="mt-2 h-1.5 rounded-full bg-surface-muted"
        >
          <div
            className="h-full rounded-full"
            style={{ width: `${percent}%`, background: 'var(--reading)' }}
          />
        </div>
      )}
      <p className="mt-1 text-xs text-muted tabular-nums">
        {formatNumber(pagesRead)}
        {totalPages ? ` of ${formatNumber(totalPages)}` : ''} pages
      </p>
    </li>
  );
}
