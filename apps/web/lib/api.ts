import { apiErrorSchema, type ApiErrorBody, type ApiSuccessBody } from '@liiv/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body?: ApiErrorBody['error'],
  ) {
    super(message);
  }
}

/** Unwraps the API envelope, or throws an ApiError with a message that is safe to display. */
export async function readResponse<T>(response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return (body as ApiSuccessBody<T>).data;
  const parsed = apiErrorSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(response.status, 'LiiV is not responding. Please try again.');
  }
  throw new ApiError(response.status, parsed.data.error.message, parsed.data.error);
}

export async function api<T = null>(
  path: string,
  { method = 'GET', body }: { method?: string; body?: unknown } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Could not reach LiiV. Check your connection.');
  }
  return readResponse<T>(response);
}

export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}
