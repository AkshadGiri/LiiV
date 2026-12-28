'use client';

import type { NewApiKey } from '@liiv/shared';
import { Tabs } from 'radix-ui';
import { useState } from 'react';
import { PageHeader } from '@/components/ui/section';
import { useAccount } from '@/hooks/use-account';
import { useUrlState } from '@/hooks/use-url-state';
import { ApiKeys } from './api-keys';
import { Explorer } from './explorer';
import { SecretDialog } from './secret-dialog';
import { Usage } from './usage';

const TABS = [
  { value: 'keys', label: 'API keys' },
  { value: 'explorer', label: 'Explorer' },
  { value: 'usage', label: 'Usage' },
] as const;

export function DeveloperContent() {
  const { data: account } = useAccount();
  const { params, update } = useUrlState();
  const [created, setCreated] = useState<NewApiKey | null>(null);
  // Held in memory only, so leaving or reloading the page forgets it.
  const [secret, setSecret] = useState('');
  const tab = TABS.find(({ value }) => value === params.get('tab'))?.value ?? 'keys';
  const open = (value: string) => update({ tab: value === 'keys' ? null : value });

  return (
    <>
      <PageHeader
        title="Developer API"
        description="Read your own data from scripts, apps and dashboards."
      />
      <Tabs.Root value={tab} onValueChange={open}>
        <Tabs.List aria-label="Developer API" className="mb-6 flex gap-6 border-b">
          {TABS.map(({ value, label }) => (
            <Tabs.Trigger
              key={value}
              value={value}
              className="-mb-px border-b-2 border-transparent pb-2.5 text-muted hover:text-foreground data-[state=active]:border-accent data-[state=active]:font-medium data-[state=active]:text-foreground"
            >
              {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="keys">
          <ApiKeys
            timezone={account.timezone}
            onSecret={(key) => {
              setCreated(key);
              setSecret(key.secret);
            }}
          />
        </Tabs.Content>
        <Tabs.Content value="explorer">
          <Explorer secret={secret} onSecretChange={setSecret} />
        </Tabs.Content>
        <Tabs.Content value="usage">
          <Usage timezone={account.timezone} />
        </Tabs.Content>
      </Tabs.Root>
      <SecretDialog
        created={created}
        onClose={() => setCreated(null)}
        onTry={() => {
          setCreated(null);
          open('explorer');
        }}
      />
    </>
  );
}
