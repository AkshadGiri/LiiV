import type { ReactNode } from 'react';
import { SiteFooter } from '@/features/site/site-footer';
import { SiteHeader } from '@/features/site/site-header';
import { isSignedIn } from '@/lib/server-api';

export default async function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader signedIn={await isSignedIn()} />
      <main>{children}</main>
      <SiteFooter />
    </>
  );
}
