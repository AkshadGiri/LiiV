'use client';

import { connectErrorSchema } from '@liiv/shared';
import { Notice } from '@/components/ui/notice';
import { LoadError } from '@/components/ui/panel';
import { PageHeader, Section } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { useAccount } from '@/hooks/use-account';
import { useUrlState } from '@/hooks/use-url-state';
import { errorMessage } from '@/lib/api';
import { CsvImport } from './csv-import';
import { ImportHistory } from './import-history';
import { IntegrationCard } from './integration-card';
import { CONNECT_ERRORS, PROVIDERS } from './providers';
import { useIntegrations } from './queries';

export function IntegrationsContent() {
  const { data: account } = useAccount();
  const integrations = useIntegrations();
  const isDemo = account.demoExpiresAt !== null;

  return (
    <>
      <PageHeader
        title="Integrations"
        description="Bring in records from the tools you already use."
      />
      {isDemo && (
        <Notice tone="warning" className="mb-8">
          Demo workspaces hold sample records only, so accounts and files cannot be added here.
          Create an account to use your own data.
        </Notice>
      )}
      <ConnectResult />
      <Section
        title="Connected accounts"
        description="LiiV checks connected accounts every six hours. You can also sync at any time."
      >
        {integrations.isPending ? (
          <Skeleton className="h-64" />
        ) : integrations.isError ? (
          <LoadError
            message={errorMessage(integrations.error)}
            onRetry={() => void integrations.refetch()}
          />
        ) : (
          <ul className="space-y-4">
            {integrations.data.map((integration) => (
              <IntegrationCard
                key={integration.id}
                integration={integration}
                timezone={account.timezone}
                canConnect={!isDemo}
              />
            ))}
          </ul>
        )}
      </Section>
      {!isDemo && (
        <Section
          title="CSV import"
          description="Add workouts, nights and reading sessions from a spreadsheet or another app."
        >
          <CsvImport timezone={account.timezone} />
          <ImportHistory timezone={account.timezone} />
        </Section>
      )}
      <Section title="Planned" description="Not available yet.">
        <p className="font-medium">Health Connect</p>
        <p className="mt-1 text-muted">
          Android shares Health Connect data only with apps on the phone, so this needs a LiiV
          mobile app. Until then, use CSV import for workouts and sleep.
        </p>
      </Section>
    </>
  );
}

/** The outcome of a visit to the provider's consent page. */
function ConnectResult() {
  const { params } = useUrlState();
  const { data } = useIntegrations();
  const error = connectErrorSchema.safeParse(params.get('error'));
  if (error.success) {
    return (
      <Notice tone="danger" className="mb-8">
        {CONNECT_ERRORS[error.data]}
      </Notice>
    );
  }
  const connected = data?.find(
    ({ id, connection }) => id === params.get('connected') && connection?.status === 'ACTIVE',
  );
  return (
    connected && (
      <Notice tone="success" className="mb-8">
        {PROVIDERS[connected.id].name} is connected.
      </Notice>
    )
  );
}
