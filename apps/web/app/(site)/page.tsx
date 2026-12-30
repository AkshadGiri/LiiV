import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { StartDemo } from '@/features/auth/start-demo';
import { ApiSection } from '@/features/site/api-section';
import { DayStrip } from '@/features/site/day-strip';
import { Faq, Features, HowItWorks, Pricing, Privacy, Sources } from '@/features/site/sections';
import { isSignedIn } from '@/lib/server-api';

export const metadata: Metadata = {
  title: { absolute: 'LiiV: Your entire life. One intelligent API.' },
  description:
    'Connect your coding, fitness, sleep, reading and productivity data. Understand your patterns and read your own data through one API.',
};

export default async function LandingPage() {
  const signedIn = await isSignedIn();
  return (
    <div className="mx-auto max-w-6xl px-4 text-base sm:px-6">
      <section className="pt-14 pb-20 sm:pt-20">
        <h1 className="max-w-4xl text-4xl leading-[1.05] font-semibold tracking-tighter text-balance sm:text-6xl">
          Your entire life. One intelligent API.
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-muted">
          Connect your coding, fitness, sleep, reading and productivity data into one intelligent
          ecosystem. Understand your patterns and access your personal data through one unified API.
        </p>
        <Start signedIn={signedIn} className="mt-8 mb-14" />
        <DayStrip />
      </section>
      <HowItWorks />
      <Sources />
      <Features />
      <ApiSection />
      <Privacy />
      <Pricing />
      <Faq />
      <section className="border-t py-20">
        <h2 className="max-w-2xl text-3xl font-semibold tracking-tight text-balance">
          See your own days on one clock
        </h2>
        <Start signedIn={signedIn} className="mt-6" />
      </section>
    </div>
  );
}

/** A demo would replace the session of someone who is signed in, so they only get the way back. */
function Start({ signedIn, className }: { signedIn: boolean; className: string }) {
  return (
    <div className={className}>
      {signedIn ? (
        <Link href="/overview" className={buttonVariants({ size: 'lg' })}>
          Open your overview
        </Link>
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            <Link href="/signup" className={buttonVariants({ size: 'lg' })}>
              Get started
            </Link>
            <StartDemo size="lg">Explore dashboard</StartDemo>
          </div>
          <p className="mt-3 text-sm text-muted">
            The dashboard opens with simulated data. No account needed.
          </p>
        </>
      )}
    </div>
  );
}
