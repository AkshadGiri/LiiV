'use client';

import {
  type Dashboard,
  MAX_WIDGETS,
  type SaveDashboardInput,
  saveDashboardSchema,
  type Widget,
} from '@liiv/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { EmptyState, LoadError, Panel } from '@/components/ui/panel';
import { PageHeader } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { RangePicker } from '@/features/range/range-picker';
import { useUrlState } from '@/hooks/use-url-state';
import { api, ApiError, errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { AddWidget } from './add-widget';
import { dashboardKey, DASHBOARDS_KEY, useDashboard } from './queries';
import { WIDGET_WIDTHS, WidgetContent, widgetTitle } from './widgets';

export function DashboardView({ id }: { id: string }) {
  const { params, update } = useUrlState();
  const dashboard = useDashboard(id);
  if (dashboard.isPending) return <Skeleton className="h-96" />;
  if (dashboard.isError) {
    const { error } = dashboard;
    // An address with an invalid ID leads nowhere either.
    return error instanceof ApiError && [404, 422].includes(error.status) ? (
      <EmptyState
        title="This dashboard does not exist"
        action={
          <Link href="/dashboards" className={buttonVariants({ variant: 'secondary' })}>
            All dashboards
          </Link>
        }
      >
        It may have been deleted.
      </EmptyState>
    ) : (
      <LoadError message={errorMessage(error)} onRetry={() => void dashboard.refetch()} />
    );
  }
  const setEditing = (editing: boolean) => update({ edit: editing ? '1' : null });
  return params.get('edit') ? (
    <Editor dashboard={dashboard.data} onClose={() => setEditing(false)} />
  ) : (
    <Display dashboard={dashboard.data} onEdit={() => setEditing(true)} />
  );
}

const GRID = 'grid gap-6 sm:grid-cols-2 lg:grid-cols-4';

function Display({ dashboard, onEdit }: { dashboard: Dashboard; onEdit: () => void }) {
  const edit = (
    <Button variant="secondary" onClick={onEdit}>
      <Pencil aria-hidden /> Edit
    </Button>
  );
  return (
    <>
      <PageHeader
        title={dashboard.name}
        description="Your own selection of numbers and charts."
        actions={
          <div className="flex flex-wrap items-start gap-2">
            <RangePicker />
            {edit}
          </div>
        }
      />
      {dashboard.widgets.length === 0 ? (
        <EmptyState title="No widgets yet" action={edit}>
          Add the numbers and charts that you want to see together.
        </EmptyState>
      ) : (
        <div className={GRID}>
          {dashboard.widgets.map((widget) => (
            <Panel
              key={widget.id}
              title={widgetTitle(widget)}
              className={WIDGET_WIDTHS[widget.type]}
            >
              <WidgetContent widget={widget} />
            </Panel>
          ))}
        </div>
      )}
    </>
  );
}

function Editor({ dashboard, onClose }: { dashboard: Dashboard; onClose: () => void }) {
  const client = useQueryClient();
  const [name, setName] = useState(dashboard.name);
  const [widgets, setWidgets] = useState(dashboard.widgets);
  const [error, setError] = useState<string>();
  const save = useMutation({
    mutationFn: (body: SaveDashboardInput) =>
      api<Dashboard>(`/dashboards/${dashboard.id}`, { method: 'PUT', body }),
    onSuccess: async (saved) => {
      client.setQueryData(dashboardKey(saved.id), saved);
      onClose();
      await client.invalidateQueries({ queryKey: DASHBOARDS_KEY, exact: true });
    },
    onError: (cause) => toast.error(errorMessage(cause)),
  });

  const submit = () => {
    const result = saveDashboardSchema.safeParse({ name, widgets });
    setError(result.error?.issues[0]?.message);
    if (result.success) save.mutate(result.data);
  };
  const move = (index: number, by: number) =>
    setWidgets((current) => {
      const next = [...current];
      const [moved] = next.splice(index, 1);
      next.splice(index + by, 0, moved!);
      return next;
    });

  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="w-full max-w-sm">
          <TextField
            label="Dashboard name"
            value={name}
            maxLength={60}
            error={error}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button pending={save.isPending} onClick={submit}>
            Save
          </Button>
        </div>
      </div>
      <div className="space-y-6">
        {widgets.length < MAX_WIDGETS ? (
          <AddWidget onAdd={(widget) => setWidgets((current) => [...current, widget])} />
        ) : (
          <p className="text-muted">A dashboard holds up to {MAX_WIDGETS} widgets.</p>
        )}
        <ul className={GRID}>
          {widgets.map((widget, index) => (
            <li key={widget.id} className={cn('min-w-0', WIDGET_WIDTHS[widget.type])}>
              <Panel
                title={widgetTitle(widget)}
                action={
                  <WidgetActions
                    widget={widget}
                    first={index === 0}
                    last={index === widgets.length - 1}
                    onMove={(by) => move(index, by)}
                    onRemove={() =>
                      setWidgets((current) => current.filter(({ id }) => id !== widget.id))
                    }
                  />
                }
              >
                <WidgetContent widget={widget} />
              </Panel>
            </li>
          ))}
        </ul>
        <DeleteDashboard dashboard={dashboard} />
      </div>
    </>
  );
}

function WidgetActions({
  widget,
  first,
  last,
  onMove,
  onRemove,
}: {
  widget: Widget;
  first: boolean;
  last: boolean;
  onMove: (by: number) => void;
  onRemove: () => void;
}) {
  const title = widgetTitle(widget);
  const actions = [
    { label: `Move ${title} up`, icon: ArrowUp, disabled: first, run: () => onMove(-1) },
    { label: `Move ${title} down`, icon: ArrowDown, disabled: last, run: () => onMove(1) },
    { label: `Remove ${title}`, icon: Trash2, disabled: false, run: onRemove },
  ];
  return (
    <div className="-my-1.5 -mr-2 flex">
      {actions.map(({ label, icon: Icon, disabled, run }) => (
        <Button
          key={label}
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label={label}
          disabled={disabled}
          onClick={run}
        >
          <Icon aria-hidden />
        </Button>
      ))}
    </div>
  );
}

function DeleteDashboard({ dashboard: { id, name } }: { dashboard: Dashboard }) {
  const client = useQueryClient();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const remove = useMutation({
    mutationFn: () => api(`/dashboards/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      toast.success(`“${name}” was deleted`);
      router.push('/dashboards');
      await client.invalidateQueries({ queryKey: DASHBOARDS_KEY, exact: true });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <div className="flex flex-wrap items-center gap-2 border-t pt-6">
      {confirming ? (
        <>
          <p className="mr-2">Delete this dashboard? Your records stay.</p>
          <Button
            variant="danger"
            size="sm"
            pending={remove.isPending}
            onClick={() => remove.mutate()}
          >
            Yes, delete it
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
            Keep it
          </Button>
        </>
      ) : (
        <Button variant="danger" size="sm" onClick={() => setConfirming(true)}>
          Delete dashboard
        </Button>
      )}
    </div>
  );
}
