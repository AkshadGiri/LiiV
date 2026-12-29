'use client';

import { createDashboardSchema, type Dashboard, MAX_DASHBOARDS } from '@liiv/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Dialog } from 'radix-ui';
import { type FormEvent, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { ModalContent } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { EmptyState, LoadError } from '@/components/ui/panel';
import { PageHeader } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { api, errorMessage } from '@/lib/api';
import { DASHBOARDS_KEY, useDashboards } from './queries';

export function DashboardsContent() {
  const dashboards = useDashboards();
  const count = dashboards.data?.length ?? 0;
  return (
    <>
      <PageHeader
        title="Dashboards"
        description="Put the numbers and charts you care about on one page."
        actions={
          count >= MAX_DASHBOARDS ? (
            <p>You have reached the limit of {MAX_DASHBOARDS} dashboards.</p>
          ) : (
            count > 0 && <CreateDashboard />
          )
        }
      />
      {dashboards.isPending ? (
        <Skeleton className="h-40" />
      ) : dashboards.isError ? (
        <LoadError
          message={errorMessage(dashboards.error)}
          onRetry={() => void dashboards.refetch()}
        />
      ) : count === 0 ? (
        <EmptyState title="No dashboards yet" action={<CreateDashboard />}>
          For example, put sleep next to workouts, or keep one page for a project.
        </EmptyState>
      ) : (
        <ul className="rounded-lg border bg-surface">
          {dashboards.data.map(({ id, name, widgets }) => (
            <li key={id} className="border-t first:border-t-0">
              <Link
                href={`/dashboards/${id}`}
                className="flex items-center gap-4 p-4 hover:bg-surface-muted"
              >
                <span className="min-w-0 flex-1 font-medium break-words">{name}</span>
                <span className="text-xs text-muted">
                  {widgets.length} {widgets.length === 1 ? 'widget' : 'widgets'}
                </span>
                <ChevronRight className="size-4 text-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function CreateDashboard() {
  return (
    <Dialog.Root>
      <Dialog.Trigger className={buttonVariants()}>
        <Plus aria-hidden /> New dashboard
      </Dialog.Trigger>
      <ModalContent title="New dashboard">
        <CreateForm />
      </ModalContent>
    </Dialog.Root>
  );
}

function CreateForm() {
  const client = useQueryClient();
  const router = useRouter();
  const [error, setError] = useState<string>();
  const create = useMutation({
    mutationFn: (body: { name: string }) => api<Dashboard>('/dashboards', { method: 'POST', body }),
    onSuccess: async ({ id }) => {
      router.push(`/dashboards/${id}?edit=1`);
      await client.invalidateQueries({ queryKey: DASHBOARDS_KEY, exact: true });
    },
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get('name');
    const result = createDashboardSchema.safeParse({ name });
    setError(result.error?.issues[0]?.message);
    if (result.success) create.mutate(result.data);
  };
  return (
    <form noValidate onSubmit={submit} className="space-y-5">
      {create.isError && <Notice tone="danger">{errorMessage(create.error)}</Notice>}
      <TextField label="Name" name="name" maxLength={60} autoComplete="off" error={error} />
      <Button type="submit" className="w-full" pending={create.isPending}>
        Create dashboard
      </Button>
    </form>
  );
}
