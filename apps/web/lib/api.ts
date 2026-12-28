import {
  apiErrorSchema,
  type ApiErrorBody,
  type ApiSuccessBody,
  type Pagination,
} from '@liiv/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body?: ApiErrorBody['error'],
  ) {
    super(message);
  }
}

/** Returns the API envelope, or throws an ApiError with a message that is safe to display. */
async function readEnvelope<T>(response: Response): Promise<ApiSuccessBody<T>> {
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return body as ApiSuccessBody<T>;
  const parsed = apiErrorSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(response.status, 'LiiV is not responding. Please try again.');
  }
  throw new ApiError(response.status, parsed.data.error.message, parsed.data.error);
}

export async function readResponse<T>(response: Response): Promise<T> {
  return (await readEnvelope<T>(response)).data;
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  /** Sent unchanged, instead of a JSON body. */
  csv?: Blob;
}

async function send(
  path: string,
  { method = 'GET', body, csv }: RequestOptions,
): Promise<Response> {
  const content = csv
    ? { headers: { 'content-type': 'text/csv' }, body: csv }
    : body !== undefined && {
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      };
  try {
    return await fetch(`/api${path}`, { method, ...content });
  } catch {
    throw new ApiError(0, 'Could not reach LiiV. Check your connection.');
  }
}

export async function api<T = null>(path: string, options: RequestOptions = {}): Promise<T> {
  return readResponse<T>(await send(path, options));
}

export interface PageOf<T> {
  items: T[];
  pagination: Pagination;
}

export async function apiPage<T>(path: string): Promise<PageOf<T>> {
  const { data, meta } = await readEnvelope<T[]>(await send(path, {}));
  return { items: data, pagination: meta.pagination ?? { page: 1, pageSize: 0, total: 0 } };
}

export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}
