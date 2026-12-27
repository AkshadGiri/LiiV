import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Notice } from '@/components/ui/notice';
import { AuthCard, linkStyles } from '@/features/auth/auth-card';
import { LoginForm } from '@/features/auth/login-form';
import { DemoButton } from '@/features/auth/demo-button';
import { OAuthButtons } from '@/features/auth/oauth-buttons';
import { oauthErrorMessage } from '@/features/auth/oauth-errors';
import { getAccount, getAuthOptions } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Log in' };

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const [account, options, { error }] = await Promise.all([
    getAccount(),
    getAuthOptions(),
    searchParams,
  ]);
  if (account) redirect('/overview');
  const message = oauthErrorMessage(error);
  return (
    <AuthCard
      title="Log in to LiiV"
      description="Your entire life. One intelligent API."
      footer={
        <>
          New here?{' '}
          <Link href="/signup" className={linkStyles}>
            Create an account
          </Link>
        </>
      }
    >
      {message && (
        <Notice tone="danger" className="mb-5">
          {message}
        </Notice>
      )}
      <OAuthButtons options={options} />
      <LoginForm />
      <DemoButton />
    </AuthCard>
  );
}
