import type { Metadata } from 'next';
import { AuthCard } from '@/features/auth/auth-card';
import { VerifyEmail } from '@/features/auth/verify-email';

export const metadata: Metadata = { title: 'Confirm your email' };

export default function VerifyEmailPage() {
  return (
    <AuthCard title="Confirm your email" description="One click and your address is confirmed.">
      <VerifyEmail />
    </AuthCard>
  );
}
