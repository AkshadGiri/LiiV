'use client';

import type { NewApiKey } from '@liiv/shared';
import { useState } from 'react';
import { PageHeader } from '@/components/ui/section';
import { TabView } from '@/components/ui/tabs';
import { useAccount } from '@/hooks/use-account';
import { useUrlState } from '@/hooks/use-url-state';
import { ApiKeys } from './api-keys';
import { Explorer } from './explorer';
import { SecretDialog } from './secret-dialog';
import { Usage } from './usage';

const TABS = ['keys', 'explorer', 'usage'];

export function DeveloperContent() {
  const { data: account } = useAccount();
  const { params, update } = useUrlState();
  const [created, setCreated] = useState<NewApiKey | null>(null);
  // Held in memory only, so leaving or reloading the page forgets it.
  const [secret, setSecret] = useState('');
  const tab = TABS.find((value) => value === params.get('tab')) ?? 'keys';
  const open = (value: string) => update({ tab: value === 'keys' ? null : value });

  return (
    <>
      <PageHeader
        title="Developer API"
        description="Read your own data from scripts, apps and dashboards."
      />
      <TabView
        label="Developer API"
        value={tab}
        onChange={open}
        tabs={[
          {
            value: 'keys',
            label: 'API keys',
            content: (
              <ApiKeys
                timezone={account.timezone}
                onSecret={(key) => {
                  setCreated(key);
                  setSecret(key.secret);
                }}
              />
            ),
          },
          {
            value: 'explorer',
            label: 'Explorer',
            content: <Explorer secret={secret} onSecretChange={setSecret} />,
          },
          { value: 'usage', label: 'Usage', content: <Usage timezone={account.timezone} /> },
        ]}
      />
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
