import type { ReactNode } from 'react';
import { Wordmark } from '@/components/brand/wordmark';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center px-4 py-16 sm:pt-[16vh]">
      <Wordmark className="mb-10 h-8" />
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
