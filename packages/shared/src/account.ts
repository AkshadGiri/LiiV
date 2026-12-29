import { z } from 'zod';
import { ACTIVITY_CATEGORIES, activityCategorySchema } from './activity';

export const PASSWORD_MIN_LENGTH = 10;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email is too long')
  .pipe(z.email('Enter a valid email address'));

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(128, 'Use at most 128 characters');

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter your name')
  .max(80, 'Use at most 80 characters');

export function isTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    // Offsets such as "+05:30" are valid for Intl but are not IANA zones.
    return /^[A-Za-z]/.test(value);
  } catch {
    return false;
  }
}
export const timezoneSchema = z.string().max(64).refine(isTimezone, 'Unknown timezone');

export const signupSchema = z.object({
  displayName: displayNameSchema,
  email: emailSchema,
  password: newPasswordSchema,
  timezone: timezoneSchema.optional(),
});
export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password').max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const startDemoSchema = z.object({ timezone: timezoneSchema.optional() });

const emailTokenSchema = z.string().min(20).max(128);
export const resetPasswordSchema = z.object({
  token: emailTokenSchema,
  password: newPasswordSchema,
});
export const verifyEmailSchema = z.object({ token: emailTokenSchema });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password').max(128),
  newPassword: newPasswordSchema,
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const updateAccountSchema = z
  .object({ displayName: displayNameSchema, timezone: timezoneSchema })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update');
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;

export const oauthProviderSchema = z.enum(['google', 'github']);
export type OAuthProviderId = z.infer<typeof oauthProviderSchema>;

export const authOptionsSchema = z.object({ google: z.boolean(), github: z.boolean() });
export type AuthOptions = z.infer<typeof authOptionsSchema>;

export const accountSchema = z.object({
  id: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  /** Set for demo workspaces, which hold simulated data and delete themselves. */
  demoExpiresAt: z.string().nullable(),
  hasPassword: z.boolean(),
  linkedProviders: z.array(oauthProviderSchema),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  timezone: z.string(),
  createdAt: z.string(),
});
export type Account = z.infer<typeof accountSchema>;

export const sessionSchema = z.object({
  id: z.string(),
  userAgent: z.string().nullable(),
  createdAt: z.string(),
  lastUsedAt: z.string(),
  current: z.boolean(),
});
export type SessionInfo = z.infer<typeof sessionSchema>;

/** Values of `?error=` that the API may send the browser back to /login with. */
export const oauthErrorSchema = z.enum([
  'oauth_cancelled',
  'oauth_expired',
  'oauth_failed',
  'oauth_email_unverified',
  'oauth_account_exists',
]);
export type OAuthError = z.infer<typeof oauthErrorSchema>;

// ─── Ownership ───────────────────────────────────────────────────────────────

const categoryList = z
  .array(activityCategorySchema)
  .transform((categories) => ACTIVITY_CATEGORIES.filter((item) => categories.includes(item)));

export const privacySchema = z.object({
  /** Categories that API keys and webhooks may reveal, whatever a key is allowed to read. */
  apiCategories: categoryList,
  /** Categories whose results a language model may see, if the user switched one on. */
  aiCategories: categoryList,
});
export type Privacy = z.infer<typeof privacySchema>;
export const updatePrivacySchema = privacySchema.partial();

export const exportFormatSchema = z.enum(['json', 'csv']);
export type ExportFormat = z.infer<typeof exportFormatSchema>;

export const deleteAccountSchema = z.object({
  /** Typed by the user, so that nobody deletes an account by accident. */
  email: emailSchema,
  /** Required if the account has one. */
  password: z.string().max(128).optional(),
});
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
