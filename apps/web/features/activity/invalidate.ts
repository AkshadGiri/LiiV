import type { QueryClient } from '@tanstack/react-query';

/** Everything derived from activities. */
export async function invalidateActivityData(client: QueryClient): Promise<void> {
  await Promise.all(
    ['activities', 'analytics', 'books', 'goals', 'insights'].map((key) =>
      client.invalidateQueries({ queryKey: [key] }),
    ),
  );
}
