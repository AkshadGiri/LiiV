'use client';

import { ACTIVITY_CATEGORIES, type ActivityCategory, type Privacy } from '@liiv/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { LoadError } from '@/components/ui/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { api, errorMessage } from '@/lib/api';
import { CATEGORIES } from '@/lib/categories';

const KEY = ['privacy'];
const COLUMNS: { key: keyof Privacy; label: string; who: string }[] = [
  { key: 'apiCategories', label: 'API and webhooks', who: 'programs' },
  { key: 'aiCategories', label: 'AI model', who: 'the AI model' },
];

export function PrivacySettings() {
  const client = useQueryClient();
  const privacy = useQuery({ queryKey: KEY, queryFn: () => api<Privacy>('/account/privacy') });
  const save = useMutation({
    mutationFn: (body: Partial<Privacy>) =>
      api<Privacy>('/account/privacy', { method: 'PATCH', body }),
    onSuccess: (saved) => client.setQueryData(KEY, saved),
    onError: (error) => toast.error(errorMessage(error)),
  });

  if (privacy.isPending) return <Skeleton className="h-56" />;
  if (privacy.isError) {
    return (
      <LoadError message={errorMessage(privacy.error)} onRetry={() => void privacy.refetch()} />
    );
  }
  // Shows the choice at once. It falls back to the stored one if saving fails.
  const current = { ...privacy.data, ...(save.isPending && save.variables) };
  const toggle = (key: keyof Privacy, category: ActivityCategory) =>
    save.mutate({
      [key]: current[key].includes(category)
        ? current[key].filter((item) => item !== category)
        : [...current[key], category],
    });

  return (
    <>
      <div className="rounded-lg border bg-surface">
        <table className="w-full">
          <thead>
            <tr className="text-xs text-muted">
              <th scope="col" className="px-4 py-3 text-left font-medium">
                May be used by
              </th>
              {COLUMNS.map(({ key, label }) => (
                <th key={key} scope="col" className="px-2 py-3 font-medium">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ACTIVITY_CATEGORIES.map((category) => {
              const { label, icon: Icon, color } = CATEGORIES[category];
              return (
                <tr key={category} className="border-t">
                  <th scope="row" className="px-4 py-3 text-left font-medium">
                    <span className="flex items-center gap-2">
                      <Icon className="size-4" style={{ color }} aria-hidden />
                      {label}
                    </span>
                  </th>
                  {COLUMNS.map(({ key, who }) => (
                    <td key={key} className="px-2 py-3 text-center">
                      <input
                        type="checkbox"
                        className="size-4 align-middle accent-accent"
                        aria-label={`${label} may be used by ${who}`}
                        checked={current[key].includes(category)}
                        disabled={save.isPending}
                        onChange={() => toggle(key, category)}
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">
        Changes apply at once, also to API keys you already created. The AI model is only used if
        you switch it on under Insights.
      </p>
    </>
  );
}
