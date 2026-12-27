import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AuthCard, linkStyles } from '@/features/auth/auth-card';
import { DemoButton } from '@/features/auth/demo-button';
import { OAuthButtons } from '@/features/auth/oauth-buttons';
import { SignupForm } from '@/features/auth/signup-form';
import { getAccount, getAuthOptions } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Create an account' };

export default async function SignupPage() {
  const [account, options] = await Promise.all([getAccount(), getAuthOptions()]);
  if (account) redirect('/overview');
  return (
    <AuthCard
      title="Create your vault"
      description="One place for the data your apps keep apart."
      footer={
        <>
          Already have an account?{' '}
          <Link href="/login" className={linkStyles}>
            Log in
          </Link>
        </>
      }
    >
      <OAuthButtons options={options} />
      <SignupForm />
      <DemoButton />
    </AuthCard>
  );
}
