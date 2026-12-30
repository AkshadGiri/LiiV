import Link from 'next/link';
import { Wordmark } from '@/components/brand/wordmark';
import { SOURCE_URL } from '@/lib/site';

const linkClass = 'text-muted hover:text-foreground';

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-12 sm:px-6 md:flex-row md:items-start md:justify-between">
        <div>
          <Wordmark className="h-6" />
          <p className="mt-3 max-w-xs text-muted">Connect your data. Understand your life.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-8 gap-y-3">
          {/* Plain links: the API serves this page, and the other one leaves the site. */}
          <a href="/api/v1/docs" className={linkClass}>
            API reference
          </a>
          <a href={SOURCE_URL} className={linkClass}>
            Source code
          </a>
          <Link href="/privacy" className={linkClass}>
            Privacy policy
          </Link>
          <Link href="/terms" className={linkClass}>
            Terms and conditions
          </Link>
        </nav>
      </div>
    </footer>
  );
}
