import type { PublicEndpoint } from '@liiv/shared';

export const API_BASE = '/api/v1';
export const SAMPLE_ID = '00000000-0000-0000-0000-000000000000';

/** The path below the base URL, with only the parameters that have a value. */
export function requestPath({ path }: PublicEndpoint, values: Record<string, string>): string {
  const { id, ...rest } = values;
  const query = new URLSearchParams(
    Object.entries(rest).flatMap(([key, value]) => (value.trim() ? [[key, value.trim()]] : [])),
  ).toString();
  const filled = path.replace('{id}', encodeURIComponent(id?.trim() || SAMPLE_ID));
  return query ? `${filled}?${query}` : filled;
}

/** Examples read the key from the environment, so copying one never copies a secret. */
export const EXAMPLES = {
  cURL: (url: string) => `curl "${url}" \\
  -H "Authorization: Bearer $LIIV_API_KEY"`,
  JavaScript: (url: string) => `const response = await fetch(${JSON.stringify(url)}, {
  headers: { Authorization: \`Bearer \${process.env.LIIV_API_KEY}\` },
});
const body = await response.json();
if (!response.ok) throw new Error(body.error.message);
console.log(body.data);`,
  Python: (url: string) => `import os
import requests

response = requests.get(
    ${JSON.stringify(url)},
    headers={"Authorization": f"Bearer {os.environ['LIIV_API_KEY']}"},
    timeout=10,
)
response.raise_for_status()
print(response.json()["data"])`,
};
export type Language = keyof typeof EXAMPLES;
export const LANGUAGES = Object.keys(EXAMPLES) as Language[];

export interface Answer {
  status: number;
  durationMs: number;
  remaining: string | null;
  body: string;
}

/** Calls the API as a program would: with the key and without the session cookie. */
export async function sendRequest(path: string, secret: string): Promise<Answer> {
  const started = performance.now();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { authorization: `Bearer ${secret}` },
    credentials: 'omit',
    cache: 'no-store',
  });
  const text = await response.text();
  return {
    status: response.status,
    durationMs: Math.round(performance.now() - started),
    remaining: response.headers.get('x-ratelimit-remaining'),
    body: indent(text),
  };
}

function indent(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}
