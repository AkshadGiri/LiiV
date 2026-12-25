'use client';

import { Button } from '@/components/ui/button';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-xl font-semibold">LiiV could not load this page</h1>
      <p className="text-muted">The service may be temporarily unavailable. Your data is safe.</p>
      <Button className="mt-2" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
