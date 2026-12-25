import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-xl font-semibold">This page does not exist</h1>
      <p className="text-muted">Check the address, or go back to your overview.</p>
      <Link href="/overview" className={buttonVariants({ className: 'mt-2' })}>
        Go to overview
      </Link>
    </main>
  );
}
