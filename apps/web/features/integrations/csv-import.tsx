'use client';

import {
  IMPORT_FORMATS,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  type ImportInfo,
  type ImportKind,
  importKindSchema,
} from '@liiv/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SelectField, TextField } from '@/components/ui/field';
import { api, errorMessage } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { refreshImports } from './queries';

export const KIND_LABELS: Record<ImportKind, string> = {
  fitness: 'Workouts',
  sleep: 'Sleep',
  reading: 'Reading',
};

function checkFile(file: File | null): string | undefined {
  if (!file) return 'Choose a CSV file.';
  if (file.size === 0) return 'This file is empty.';
  if (file.size > IMPORT_MAX_BYTES) return 'This file is larger than 2 MB. Split it into parts.';
  return undefined;
}

export function CsvImport({ timezone }: { timezone: string }) {
  const client = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<ImportKind>('fitness');
  const [error, setError] = useState<string>();
  const { required, optional, example } = IMPORT_FORMATS[kind];

  const upload = useMutation({
    mutationFn: (file: File) => {
      const query = new URLSearchParams({ kind, fileName: file.name.slice(0, 200) });
      return api<ImportInfo>(`/imports?${query}`, { method: 'POST', csv: file });
    },
    onSuccess: () => {
      toast.success('Import started');
      if (fileInput.current) fileInput.current.value = '';
    },
    onError: (failure) => setError(errorMessage(failure)),
    onSettled: () => refreshImports(client),
  });

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const file = fileInput.current?.files?.[0] ?? null;
    const problem = checkFile(file);
    setError(problem);
    if (file && !problem) upload.mutate(file);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <SelectField
        label="What the file contains"
        value={kind}
        onChange={(event) => setKind(importKindSchema.parse(event.target.value))}
      >
        {importKindSchema.options.map((option) => (
          <option key={option} value={option}>
            {KIND_LABELS[option]}
          </option>
        ))}
      </SelectField>
      <div className="space-y-1 text-xs text-muted">
        <p>
          Columns: <Columns names={required} />. Optional: <Columns names={optional} />.
        </p>
        <p>Times without an offset are read in your timezone, {timezone}.</p>
        <a
          className="inline-block text-accent hover:underline"
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(example)}`}
          download={`liiv-${kind}.csv`}
        >
          Download a template
        </a>
      </div>
      <TextField
        ref={fileInput}
        label="CSV file"
        type="file"
        accept=".csv,text/csv"
        className="h-auto py-1.5 file:mr-3 file:rounded file:border-0 file:bg-surface-muted file:px-2.5 file:py-1 file:text-foreground"
        hint={`Up to 2 MB and ${formatNumber(IMPORT_MAX_ROWS)} rows.`}
        error={error}
        onChange={() => setError(undefined)}
      />
      <Button type="submit" pending={upload.isPending}>
        Import
      </Button>
    </form>
  );
}

function Columns({ names }: { names: string[] }) {
  return names.map((name, index) => (
    <span key={name}>
      {index > 0 && ', '}
      <code className="text-foreground">{name}</code>
    </span>
  ));
}
