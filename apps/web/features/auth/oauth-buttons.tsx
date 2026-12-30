import type { AuthOptions, OAuthProviderId } from '@liiv/shared';
import { GitHubIcon, GoogleIcon } from '@/components/brand/provider-icons';
import { buttonVariants } from '@/components/ui/button';

const PROVIDERS: Record<OAuthProviderId, { label: string; icon: () => React.JSX.Element }> = {
  google: { label: 'Google', icon: GoogleIcon },
  github: { label: 'GitHub', icon: GitHubIcon },
};

/** Shows only providers the server has credentials for. */
export function OAuthButtons({ options }: { options: AuthOptions }) {
  const enabled = (['google', 'github'] as const).filter((provider) => options[provider]);
  if (enabled.length === 0) return null;
  return (
    <div className="mb-5 space-y-2">
      {enabled.map((provider) => {
        const { label, icon: Icon } = PROVIDERS[provider];
        return (
          // A plain link: the API answers with a redirect to the provider.
          <a
            key={provider}
            href={`/api/auth/oauth/${provider}/start`}
            className={buttonVariants({ variant: 'secondary', className: 'w-full' })}
          >
            <Icon />
            Continue with {label}
          </a>
        );
      })}
      <p className="pt-3 text-center text-xs text-muted">or use your email</p>
    </div>
  );
}
