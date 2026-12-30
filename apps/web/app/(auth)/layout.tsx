import Link from 'next/link';
import type { ReactNode } from 'react';
import { Wordmark } from '@/components/brand/wordmark';

const link = 'underline underline-offset-4 hover:text-foreground';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center px-4 py-16 sm:pt-[12vh]">
      <Link href="/" className="mb-10 rounded-md">
        <Wordmark className="h-8" />
      </Link>
      <div className="w-full max-w-sm">
        {children}
        <p className="mt-10 text-center text-xs text-muted">
          By creating an account or using the demo, you agree to the{' '}
          <Link href="/terms" className={link}>
            terms and conditions
          </Link>{' '}
          and the{' '}
          <Link href="/privacy" className={link}>
            privacy policy
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
