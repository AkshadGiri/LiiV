import { z } from 'zod';

const TIMEOUT_MS = 30_000;
const DEFAULT_WAIT_MS = 60_000;

/** The provider no longer accepts the stored tokens. */
export class ReauthRequiredError extends Error {}

/** The provider asked us to slow down until `retryAt`. */
export class RateLimitedError extends Error {
  constructor(readonly retryAt: Date) {
    super('Rate limited');
  }
}

/** An outage or network problem that usually passes. */
export class ProviderUnavailableError extends Error {}

/** The provider refused the request or sent something unexpected. Retrying will not help. */
export class ProviderRejectedError extends Error {}

/**
 * Calls a provider and turns every failure into one of the errors above. Messages never include
 * the response, which could contain personal data.
 */
export async function requestProvider<T>(
  schema: z.ZodType<T>,
  url: string | URL,
  init: RequestInit = {},
): Promise<T> {
  let response: Response;
  let text: string;
  try {
    response = await fetch(url, {
      ...init,
      headers: { accept: 'application/json', 'user-agent': 'LiiV', ...init.headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    text = await response.text();
  } catch {
    throw new ProviderUnavailableError('Request failed');
  }
  const { status, headers } = response;
  if (status === 401) throw new ReauthRequiredError('Status 401');
  if (status === 429 || (status === 403 && isRateLimit(headers, text))) {
    throw new RateLimitedError(retryTime(headers));
  }
  if (status >= 500 || status === 408) throw new ProviderUnavailableError(`Status ${status}`);
  if (!response.ok) throw new ProviderRejectedError(`Status ${status}`);
  try {
    return schema.parse(JSON.parse(text));
  } catch {
    throw new ProviderRejectedError('Unexpected response');
  }
}

function isRateLimit(headers: Headers, body: string): boolean {
  return (
    headers.has('retry-after') ||
    headers.get('x-ratelimit-remaining') === '0' ||
    /rateLimitExceeded|secondary rate limit/i.test(body)
  );
}

/** GitHub sends either header, depending on which limit was reached. */
export function retryTime(headers: Headers, now = Date.now()): Date {
  const seconds = Number(headers.get('retry-after'));
  if (seconds > 0) return new Date(now + seconds * 1000);
  const reset = Number(headers.get('x-ratelimit-reset')) * 1000;
  if (headers.get('x-ratelimit-remaining') === '0' && reset > now) return new Date(reset + 1000);
  return new Date(now + DEFAULT_WAIT_MS);
}
