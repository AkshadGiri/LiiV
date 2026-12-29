'use client';

import type { ExportFormat } from '@liiv/shared';
import { useMutation } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { download, errorMessage } from '@/lib/api';

const FORMATS: { format: ExportFormat; title: string; detail: string }[] = [
  {
    format: 'json',
    title: 'Everything, as JSON',
    detail:
      'Records, books, reports, dashboards, settings and history. Passwords and keys stay out.',
  },
  {
    format: 'csv',
    title: 'All records, as CSV',
    detail: 'One row per record, for Excel, Google Sheets or Numbers.',
  },
];

export function ExportData() {
  const run = useMutation({
    mutationFn: (format: ExportFormat) => download(`/account/export?format=${format}`),
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <ul className="rounded-lg border bg-surface">
      {FORMATS.map(({ format, title, detail }) => (
        <li
          key={format}
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t p-4 first:border-t-0"
        >
          <div className="min-w-0 flex-1 basis-60">
            <p className="font-medium">{title}</p>
            <p className="mt-0.5 text-xs text-muted">{detail}</p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            aria-label={`Download ${format.toUpperCase()}`}
            pending={run.isPending && run.variables === format}
            disabled={run.isPending}
            onClick={() => run.mutate(format)}
          >
            {!(run.isPending && run.variables === format) && <Download aria-hidden />}
            Download
          </Button>
        </li>
      ))}
    </ul>
  );
}
