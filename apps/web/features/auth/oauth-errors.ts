import { type OAuthError, oauthErrorSchema } from '@liiv/shared';

const MESSAGES: Record<OAuthError, string> = {
  oauth_cancelled: 'Sign-in was cancelled.',
  oauth_expired: 'That sign-in attempt expired. Please try again.',
  oauth_failed: 'The provider could not sign you in. Please try again.',
  oauth_email_unverified: 'Your provider account has no confirmed email. Confirm it there first.',
  oauth_account_exists:
    'An account with this email already exists. Log in with your password, or use “Forgot your password?” to claim it.',
};

/** Only known codes produce a message, so the URL cannot inject text into the page. */
export function oauthErrorMessage(code: unknown): string | null {
  const parsed = oauthErrorSchema.safeParse(code);
  return parsed.success ? MESSAGES[parsed.data] : null;
}
