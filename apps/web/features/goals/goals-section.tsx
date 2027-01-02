'use client';

import {
  type ActivityCategory,
  ADDITIVE_GOAL_STATS,
  type CreateGoalInput,
  GOAL_CATEGORIES,
  type Goal,
  type GoalStatKey,
  STATS,
  type UpdateGoalInput,
} from '@liiv/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Pencil, Plus, Target, Trash2, X } from 'lucide-react';
import { type CSSProperties, type FormEvent, useId, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { CategoryIcon } from '@/components/ui/category-icon';
import { SelectField, TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { EmptyState, LoadError, Panel } from '@/components/ui/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { api, errorMessage } from '@/lib/api';
import { CATEGORIES } from '@/lib/categories';

const GOALS_KEY = ['goals'] as const;

const STAT_UNITS: Record<GoalStatKey, string> = {
  commits: 'commits',
  pullRequests: 'pull requests',
  linesChanged: 'lines',
  activeMinutes: 'minutes',
  workouts: 'workouts',
  distanceMeters: 'metres',
  calories: 'calories',
  pagesRead: 'pages',
  readingMinutes: 'minutes',
  readingSessions: 'sessions',
  focusMinutes: 'minutes',
  tasksCompleted: 'tasks',
  meetingMinutes: 'minutes',
  learningMinutes: 'minutes',
};

export function GoalsSection() {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const goalsQuery = useQuery({
    queryKey: GOALS_KEY,
    queryFn: () => api<Goal[]>('/goals'),
  });

  const goals = goalsQuery.data ?? [];
  const usedStats = new Set<GoalStatKey>(goals.map((goal) => goal.stat));
  const availableCategories = GOAL_CATEGORIES.filter((cat) =>
    ADDITIVE_GOAL_STATS[cat].some((stat) => !usedStats.has(stat as GoalStatKey)),
  );

  const onGoalChanged = async (message: string) => {
    setStatusMessage(message);
    await queryClient.invalidateQueries({ queryKey: GOALS_KEY });
  };

  return (
    <Panel
      title="Goals"
      action={
        availableCategories.length > 0 && !adding ? (
          <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
            <Plus aria-hidden /> Add goal
          </Button>
        ) : undefined
      }
    >
      <p className="sr-only" role="status" aria-live="polite">
        {statusMessage}
      </p>

      {adding && (
        <AddGoalForm
          availableCategories={availableCategories}
          usedStats={usedStats}
          onCreated={async (goal) => {
            setAdding(false);
            toast.success('Weekly goal added');
            await onGoalChanged(`Added weekly goal for ${STATS[goal.stat].label}.`);
          }}
          onCancel={() => setAdding(false)}
        />
      )}

      {goalsQuery.isPending ? (
        <Skeleton className="h-32" />
      ) : goalsQuery.isError ? (
        <LoadError
          message={errorMessage(goalsQuery.error)}
          onRetry={() => void goalsQuery.refetch()}
        />
      ) : goals.length === 0 ? (
        !adding && (
          <EmptyState
            title="No weekly goals yet"
            action={
              <Button size="sm" onClick={() => setAdding(true)}>
                <Target aria-hidden /> Set your first goal
              </Button>
            }
          >
            Pick an additive weekly metric like commits, workout minutes, or pages read to track
            progress from Monday to Sunday.
          </EmptyState>
        )
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {goals.map((goal) => (
            <GoalCard key={goal.id} goal={goal} onChanged={onGoalChanged} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function AddGoalForm({
  availableCategories,
  usedStats,
  onCreated,
  onCancel,
}: {
  availableCategories: ActivityCategory[];
  usedStats: Set<GoalStatKey>;
  onCreated: (goal: Goal) => Promise<void>;
  onCancel: () => void;
}) {
  const initialCategory = availableCategories[0] ?? 'CODING';
  const [category, setCategory] = useState<ActivityCategory>(initialCategory);
  const statsForCategory = ADDITIVE_GOAL_STATS[category].filter(
    (s) => !usedStats.has(s as GoalStatKey),
  ) as GoalStatKey[];
  const [stat, setStat] = useState<GoalStatKey>(statsForCategory[0] ?? 'commits');
  const [target, setTarget] = useState('');
  const [targetError, setTargetError] = useState<string>();

  const create = useMutation({
    mutationFn: (body: CreateGoalInput) => api<Goal>('/goals', { method: 'POST', body }),
    onSuccess: (goal) => void onCreated(goal),
  });

  const handleCategoryChange = (nextCategory: ActivityCategory) => {
    setCategory(nextCategory);
    const nextStats = ADDITIVE_GOAL_STATS[nextCategory].filter(
      (s) => !usedStats.has(s as GoalStatKey),
    ) as GoalStatKey[];
    if (nextStats[0]) setStat(nextStats[0]);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = Number(target);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 1_000_000) {
      setTargetError('Enter a whole number between 1 and 1,000,000.');
      return;
    }
    setTargetError(undefined);
    create.mutate({ category, stat, target: parsed });
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="mb-4 space-y-4 rounded-md border bg-surface-muted/40 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">New weekly goal</h3>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onCancel}
          aria-label="Close goal form"
        >
          <X aria-hidden />
        </Button>
      </div>
      {create.isError && <Notice tone="danger">{errorMessage(create.error)}</Notice>}
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectField
          label="Category"
          value={category}
          onChange={(e) => handleCategoryChange(e.target.value as ActivityCategory)}
        >
          {availableCategories.map((cat) => (
            <option key={cat} value={cat}>
              {CATEGORIES[cat].label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Metric"
          value={stat}
          onChange={(e) => setStat(e.target.value as GoalStatKey)}
        >
          {statsForCategory.map((key) => (
            <option key={key} value={key}>
              {STATS[key].label}
            </option>
          ))}
        </SelectField>
        <TextField
          label={`Weekly target (${STAT_UNITS[stat]})`}
          type="number"
          min={1}
          max={1_000_000}
          step={1}
          placeholder="e.g. 100"
          value={target}
          error={targetError}
          onChange={(e) => setTarget(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          disabled={create.isPending || statsForCategory.length === 0}
        >
          {create.isPending ? 'Saving…' : 'Save goal'}
        </Button>
      </div>
    </form>
  );
}

function GoalCard({
  goal,
  onChanged,
}: {
  goal: Goal;
  onChanged: (message: string) => Promise<void>;
}) {
  const labelId = useId();
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [draftTarget, setDraftTarget] = useState(String(goal.target));
  const [targetError, setTargetError] = useState<string>();

  const update = useMutation({
    mutationFn: (body: UpdateGoalInput) =>
      api<Goal>(`/goals/${goal.id}`, { method: 'PATCH', body }),
    onSuccess: async () => {
      setEditing(false);
      toast.success('Weekly goal updated');
      await onChanged(`Updated weekly goal for ${STATS[goal.stat].label}.`);
    },
  });

  const remove = useMutation({
    mutationFn: () => api<null>(`/goals/${goal.id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      toast.success('Weekly goal removed');
      await onChanged(`Removed weekly goal for ${STATS[goal.stat].label}.`);
    },
  });

  const statMeta = STATS[goal.stat];
  const pct = Math.min(100, Math.round((goal.current / Math.max(goal.target, 1)) * 100));
  const reached = goal.current >= goal.target;
  const fillStyle = reached
    ? ({ '--progress-fill': 'var(--success)' } as CSSProperties)
    : undefined;

  const submitEdit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = Number(draftTarget);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 1_000_000) {
      setTargetError('Enter a whole number between 1 and 1,000,000.');
      return;
    }
    setTargetError(undefined);
    update.mutate({ target: parsed });
  };

  return (
    <li className="space-y-3 rounded-md border bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <CategoryIcon category={goal.category} />
          <div className="min-w-0">
            <p id={labelId} className="truncate font-medium">
              {statMeta.label}
            </p>
            <p className="text-xs text-muted">
              {goal.weekStart} to {goal.weekEnd}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Edit goal for ${statMeta.label}`}
            onClick={() => {
              setDraftTarget(String(goal.target));
              setTargetError(undefined);
              setEditing((prev) => !prev);
            }}
          >
            <Pencil aria-hidden />
          </Button>

          {!confirmingDelete ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Delete goal for ${statMeta.label}`}
              onClick={() => setConfirmingDelete(true)}
            >
              <Trash2 aria-hidden />
            </Button>
          ) : (
            <Button
              type="button"
              variant="danger"
              size="sm"
              autoFocus
              pending={remove.isPending}
              onClick={() => remove.mutate()}
              onBlur={() => {
                if (!remove.isPending) {
                  setConfirmingDelete(false);
                }
              }}
            >
              Confirm delete
            </Button>
          )}
        </div>
      </div>

      <progress
        className="goal-progress block h-2.5 w-full"
        max={goal.target}
        value={Math.min(goal.current, goal.target)}
        aria-labelledby={labelId}
        style={fillStyle}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-foreground">
          {statMeta.format(goal.current)} / {statMeta.format(goal.target)}
        </span>
        <span className={reached ? 'font-medium text-success' : 'text-muted'}>
          {reached ? 'Target reached (100%)' : `${pct}%`}
        </span>
      </div>

      {editing && (
        <form onSubmit={submitEdit} className="space-y-2 border-t pt-3">
          {update.isError && <Notice tone="danger">{errorMessage(update.error)}</Notice>}
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1">
              <TextField
                label={`New target (${STAT_UNITS[goal.stat]})`}
                type="number"
                min={1}
                max={1_000_000}
                step={1}
                value={draftTarget}
                error={targetError}
                onChange={(e) => setDraftTarget(e.target.value)}
              />
            </div>
            <Button type="submit" size="sm" disabled={update.isPending}>
              <Check aria-hidden /> Save
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}
