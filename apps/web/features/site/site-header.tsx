import Link from 'next/link';
import { Wordmark } from '@/components/brand/wordmark';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { buttonVariants } from '@/components/ui/button';

const LINKS = [
  { href: '/#how-it-works', label: 'How it works' },
  { href: '/#features', label: 'Features' },
  { href: '/#api', label: 'API' },
  { href: '/#privacy', label: 'Privacy' },
  { href: '/#pricing', label: 'Pricing' },
];

export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b bg-background">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-6">
        <Link href="/" className="mr-6 rounded-md">
          <Wordmark className="h-6" />
        </Link>
        <nav aria-label="Sections" className="hidden gap-6 md:flex">
          {LINKS.map(({ href, label }) => (
            <Link key={href} href={href} className="text-muted hover:text-foreground">
              {label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {signedIn ? (
            <Link href="/overview" className={buttonVariants()}>
              Open LiiV
            </Link>
          ) : (
            <>
              <Link href="/login" className={buttonVariants({ variant: 'ghost' })}>
                Log in
              </Link>
              <Link
                href="/signup"
                className={buttonVariants({ className: 'hidden sm:inline-flex' })}
              >
                Get started
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
