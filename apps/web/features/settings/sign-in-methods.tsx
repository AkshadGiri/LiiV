'use client';

import { useAccount } from '@/hooks/use-account';

export function SignInMethods() {
  const { data: account } = useAccount();
  const methods = [
    { name: 'Password', active: account.hasPassword },
    { name: 'Google', active: account.linkedProviders.includes('google') },
    { name: 'GitHub', active: account.linkedProviders.includes('github') },
  ];
  return (
    <>
      <ul className="rounded-lg border bg-surface">
        {methods.map(({ name, active }) => (
          <li key={name} className="flex justify-between border-t px-4 py-3 first:border-t-0">
            <span className="font-medium">{name}</span>
            <span className={active ? 'text-success' : 'text-muted'}>
              {active ? 'Active' : 'Not set up'}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">
        Google and GitHub link automatically when you sign in with the same confirmed email.
      </p>
    </>
  );
}
