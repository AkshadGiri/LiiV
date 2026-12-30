import { PUBLIC_ENDPOINTS } from '@liiv/shared';
import { buttonVariants } from '@/components/ui/button';
import { SiteSection } from './site-section';

const REQUEST = `const response = await fetch(
  'https://liiv.onrender.com/api/v1/sleep/history?from=2026-03-01',
  { headers: { Authorization: \`Bearer \${process.env.LIIV_API_KEY}\` } },
);
const { data } = await response.json();`;

export function ApiSection() {
  return (
    <SiteSection
      id="api"
      title="Read your own life like any other API"
      description={`${PUBLIC_ENDPOINTS.length} read-only endpoints, one response format, and a portal where you can try each of them.`}
    >
      <pre
        tabIndex={0}
        aria-label="Example request"
        className="overflow-x-auto rounded-lg border bg-surface p-5 font-mono text-sm leading-relaxed"
      >
        {REQUEST}
      </pre>
      <ul className="mt-6 grid gap-x-10 gap-y-4 sm:grid-cols-2">
        <li>
          <strong className="font-semibold">Keys with limits.</strong> Each key reads only the
          categories you pick, and can expire on a date you set.
        </li>
        <li>
          <strong className="font-semibold">Signed webhooks.</strong> Your program hears about new
          records, syncs and reports without asking.
        </li>
        <li>
          <strong className="font-semibold">OpenAPI document.</strong> Generate a client in the
          language you use.
        </li>
        <li>
          <strong className="font-semibold">Usage you can see.</strong> Requests per day, status and
          duration for every key.
        </li>
      </ul>
      {/* The API serves this page, so it is not a client-side route. */}
      <a
        href="/api/v1/docs"
        className={buttonVariants({ variant: 'secondary', className: 'mt-8' })}
      >
        Open the API reference
      </a>
    </SiteSection>
  );
}
