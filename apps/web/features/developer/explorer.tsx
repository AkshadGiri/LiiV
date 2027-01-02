'use client';

import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_TYPES,
  API_RATE_LIMIT,
  type EndpointParam,
  PUBLIC_ENDPOINTS,
  type PublicEndpoint,
  SCOPE_LABELS,
  TYPE_LABELS,
} from '@liiv/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { type FormEvent, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { SelectField, TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Panel } from '@/components/ui/panel';
import { CATEGORIES } from '@/lib/categories';
import { cn } from '@/lib/utils';
import { CopyButton } from './copy-button';
import {
  type Answer,
  API_BASE,
  EXAMPLES,
  type Language,
  LANGUAGES,
  requestPath,
  SAMPLE_ID,
  sendRequest,
} from './examples';
import { refreshDeveloper } from './queries';

const FIRST = PUBLIC_ENDPOINTS[0]!;
const codeStyles = 'overflow-auto rounded-md border bg-surface-muted p-3 font-mono text-xs';

const permissionOf = ({ scope }: PublicEndpoint) =>
  scope === 'any-category' ? 'at least one category' : SCOPE_LABELS[scope];

/** The page's own address, known only in the browser. */
const useOrigin = () =>
  useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => '',
  );

export function Explorer({
  secret,
  onSecretChange,
}: {
  secret: string;
  onSecretChange: (secret: string) => void;
}) {
  const client = useQueryClient();
  const origin = useOrigin();
  const [endpoint, setEndpoint] = useState(FIRST);
  const [values, setValues] = useState<Record<string, string>>({});
  const send = useMutation({
    mutationFn: ({ path, key }: { path: string; key: string }) => sendRequest(path, key),
    onSuccess: () => refreshDeveloper(client),
  });
  const path = requestPath(endpoint, values);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    send.mutate({ path, key: secret.trim() });
  };
  const choose = (next: string) => {
    setEndpoint(PUBLIC_ENDPOINTS.find((item) => item.path === next) ?? FIRST);
    setValues({});
    send.reset();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 text-muted">
          Base URL{' '}
          <code className="ml-1 text-xs break-all text-foreground">
            {origin}
            {API_BASE}
          </code>
        </p>
        <a
          href={`${API_BASE}/docs`}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1.5 text-accent hover:underline"
        >
          API reference <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title="Request">
          <form onSubmit={submit} className="space-y-4">
            <SelectField
              label="Endpoint"
              value={endpoint.path}
              onChange={(event) => choose(event.target.value)}
            >
              {PUBLIC_ENDPOINTS.map((item) => (
                <option key={item.path} value={item.path}>
                  GET {item.path}
                </option>
              ))}
            </SelectField>
            <p className="text-xs text-muted">
              {endpoint.summary}. The key needs access to: {permissionOf(endpoint)}.
            </p>
            {endpoint.params.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2">
                {endpoint.params.map((param) => (
                  <ParamFields
                    key={param}
                    param={param}
                    values={values}
                    onChange={(name, value) => setValues({ ...values, [name]: value })}
                  />
                ))}
              </div>
            )}
            <TextField
              label="API key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="liiv_"
              value={secret}
              onChange={(event) => onSecretChange(event.target.value)}
              hint="Kept only until you leave or reload this page."
            />
            <Button type="submit" pending={send.isPending} disabled={!secret.trim()}>
              Send request
            </Button>
          </form>
        </Panel>
        <Examples url={`${origin}${API_BASE}${path}`} />
      </div>
      {send.isError && <Notice tone="danger">Could not reach LiiV. Check your connection.</Notice>}
      {send.data && <Response answer={send.data} />}
    </div>
  );
}

function ParamFields({
  param,
  values,
  onChange,
}: {
  param: EndpointParam;
  values: Record<string, string>;
  onChange: (name: string, value: string) => void;
}) {
  const field = (name: string) => ({
    value: values[name] ?? '',
    onChange: (event: { target: { value: string } }) => onChange(name, event.target.value),
  });
  switch (param) {
    case 'range':
      return (
        <>
          <TextField label="From" type="date" {...field('from')} />
          <TextField label="To" type="date" {...field('to')} />
        </>
      );
    case 'granularity':
      return (
        <SelectField label="Trend per" {...field('granularity')}>
          <option value="">Day (default)</option>
          <option value="week">Week</option>
          <option value="month">Month</option>
        </SelectField>
      );
    case 'paging':
      return (
        <>
          <TextField label="Page" type="number" min={1} placeholder="1" {...field('page')} />
          <TextField
            label="Page size"
            type="number"
            min={1}
            max={100}
            placeholder="25"
            {...field('pageSize')}
          />
          <SelectField label="Order" {...field('sort')}>
            <option value="">Newest first (default)</option>
            <option value="oldest">Oldest first</option>
          </SelectField>
        </>
      );
    case 'filters':
      return (
        <>
          <SelectField label="Category" {...field('category')}>
            <option value="">All the key can read</option>
            {ACTIVITY_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORIES[category].label}
              </option>
            ))}
          </SelectField>
          <SelectField label="Type" {...field('type')}>
            <option value="">All types</option>
            {ACTIVITY_TYPES.map((type) => (
              <option key={type} value={type}>
                {TYPE_LABELS[type]}
              </option>
            ))}
          </SelectField>
          <TextField label="Search" maxLength={100} {...field('search')} />
        </>
      );
    case 'id':
      return (
        <TextField
          label="Record ID"
          required
          placeholder={SAMPLE_ID}
          hint="The “id” of a record from another endpoint."
          {...field('id')}
        />
      );
    case 'bookStatus':
      return (
        <SelectField label="Status" {...field('status')}>
          <option value="">All statuses</option>
          <option value="PLANNED">Planned</option>
          <option value="READING">Reading</option>
          <option value="FINISHED">Finished</option>
        </SelectField>
      );
  }
}

function Examples({ url }: { url: string }) {
  const [language, setLanguage] = useState<Language>('cURL');
  const code = EXAMPLES[language](url);
  return (
    <Panel title="Code" action={<CopyButton text={code} label="Copy code" />}>
      <div role="group" aria-label="Language" className="mb-3 flex gap-1">
        {LANGUAGES.map((value) => (
          <Button
            key={value}
            variant="ghost"
            size="sm"
            aria-pressed={value === language}
            className={cn(value === language && 'bg-surface-muted text-foreground')}
            onClick={() => setLanguage(value)}
          >
            {value}
          </Button>
        ))}
      </div>
      <pre tabIndex={0} aria-label={`${language} example`} className={codeStyles}>
        {code}
      </pre>
      <p className="mt-3 text-xs text-muted">
        Set <code>LIIV_API_KEY</code> to your key. Keep keys on servers and in scripts: anyone can
        read a key inside a web page.
      </p>
    </Panel>
  );
}

function Response({ answer: { status, durationMs, remaining, body } }: { answer: Answer }) {
  return (
    <Panel title="Response" action={<CopyButton text={body} label="Copy response" />}>
      <p role="status" className="mb-3 flex flex-wrap gap-x-4 text-xs text-muted">
        <span className={cn('font-medium', status < 400 ? 'text-success' : 'text-danger')}>
          Status {status}
        </span>
        <span>{durationMs} ms</span>
        {remaining && (
          <span>
            {remaining} of {API_RATE_LIMIT} requests left this minute
          </span>
        )}
      </p>
      <pre tabIndex={0} aria-label="Response body" className={cn(codeStyles, 'max-h-96')}>
        {body}
      </pre>
    </Panel>
  );
}
