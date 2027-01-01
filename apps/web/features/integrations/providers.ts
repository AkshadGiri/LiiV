import type { ConnectError, IntegrationId } from '@liiv/shared';
import { CalendarDays, GitBranch, type LucideIcon } from 'lucide-react';
import type React from 'react';
import { GitLabIcon } from '@/components/brand/provider-icons';

export const PROVIDERS: Record<
  IntegrationId,
  {
    name: string;
    icon: LucideIcon | ((props: { className?: string }) => React.JSX.Element);
    imports: string;
    access: string;
  }
> = {
  github: {
    name: 'GitHub',
    icon: GitBranch,
    imports: 'Your commits, pull requests and issues from the last year.',
    access: 'LiiV reads your profile and activity in public repositories.',
  },
  google_calendar: {
    name: 'Google Calendar',
    icon: CalendarDays,
    imports: 'Finished meetings and focus time from your primary calendar.',
    access: 'LiiV can read calendar events, and never changes them.',
  },
  gitlab: {
    name: 'GitLab',
    icon: GitLabIcon,
    imports: 'Your commits, merge requests and issues from the last year.',
    access:
      'LiiV gets read-only access to your GitLab profile, commits, merge requests and issues.',
  },
};

export const CONNECT_ERRORS: Record<ConnectError, string> = {
  connect_cancelled: 'Connecting was cancelled. Nothing was changed.',
  connect_expired: 'This connection attempt has expired. Please try again.',
  connect_scope:
    'LiiV did not get the access it needs. Try again and leave every permission selected.',
  connect_failed: 'The account could not be connected. Please try again.',
};
