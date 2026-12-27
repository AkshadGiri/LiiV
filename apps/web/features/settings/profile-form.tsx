'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type Account, displayNameSchema, timezoneSchema } from '@liiv/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { controlStyles, TextField } from '@/components/ui/field';
import { invalidateActivityData } from '@/features/activity/invalidate';
import { ACCOUNT_KEY, useAccount } from '@/hooks/use-account';
import { api, errorMessage } from '@/lib/api';

const profileSchema = z.object({ displayName: displayNameSchema, timezone: timezoneSchema });
type ProfileValues = z.infer<typeof profileSchema>;

export function ProfileForm({ timezones }: { timezones: string[] }) {
  const { data: account } = useAccount();
  const queryClient = useQueryClient();
  const timezoneId = useId();
  const { register, handleSubmit, formState } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    values: { displayName: account.displayName, timezone: account.timezone },
  });
  const save = useMutation({
    mutationFn: (values: ProfileValues) =>
      api<Account>('/account', { method: 'PATCH', body: values }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(ACCOUNT_KEY, updated);
      toast.success('Profile saved');
      // A new timezone moves records to other days.
      if (updated.timezone !== account.timezone) await invalidateActivityData(queryClient);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const zones = timezones.includes(account.timezone) ? timezones : [account.timezone, ...timezones];

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => void handleSubmit((values) => save.mutate(values))(event)}
    >
      <TextField
        label="Name"
        autoComplete="name"
        error={formState.errors.displayName?.message}
        {...register('displayName')}
      />
      {!account.demoExpiresAt && (
        <TextField label="Email" value={account.email} disabled readOnly />
      )}
      <div className="space-y-1.5">
        <label htmlFor={timezoneId} className="block font-medium">
          Timezone
        </label>
        <select id={timezoneId} className={controlStyles} {...register('timezone')}>
          {zones.map((zone) => (
            <option key={zone} value={zone}>
              {zone.replaceAll('_', ' ')}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" pending={save.isPending} disabled={!formState.isDirty}>
        Save changes
      </Button>
    </form>
  );
}
