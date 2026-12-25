import type { AuthOptions, OAuthProviderId } from '@liiv/shared';
import { buttonVariants } from '@/components/ui/button';

const LABELS: Record<OAuthProviderId, string> = { google: 'Google', github: 'GitHub' };

/** Shows only providers the server has credentials for. */
export function OAuthButtons({ options }: { options: AuthOptions }) {
  const enabled = (['google', 'github'] as const).filter((provider) => options[provider]);
  if (enabled.length === 0) return null;
  return (
    <div className="mb-5 space-y-2">
      {enabled.map((provider) => (
        // A plain link: the API answers with a redirect to the provider.
        <a
          key={provider}
          href={`/api/auth/oauth/${provider}/start`}
          className={buttonVariants({ variant: 'secondary', className: 'w-full' })}
        >
          Continue with {LABELS[provider]}
        </a>
      ))}
      <p className="pt-3 text-center text-xs text-muted">or use your email</p>
    </div>
  );
}
