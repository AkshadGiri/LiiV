import type { Metadata } from 'next';
import { PageHeader, Section } from '@/components/ui/section';
import { DeleteAccount } from '@/features/settings/delete-account';
import { ExportData } from '@/features/settings/export-data';
import { PasswordSettings } from '@/features/settings/password-settings';
import { PrivacySettings } from '@/features/settings/privacy-settings';
import { ProfileForm } from '@/features/settings/profile-form';
import { RealAccountOnly } from '@/features/settings/real-account-only';
import { SessionList } from '@/features/settings/session-list';
import { SignInMethods } from '@/features/settings/sign-in-methods';
import { ThemePicker } from '@/features/settings/theme-picker';

export const metadata: Metadata = { title: 'Settings' };

export default function SettingsPage() {
  // Built on the server because browsers ship slightly different zone lists.
  const timezones = [...new Set(['UTC', ...Intl.supportedValuesOf('timeZone')])];
  return (
    <>
      <PageHeader title="Settings" description="Manage your account, your privacy and your data." />
      <Section
        title="Profile"
        description="Your timezone decides which day an activity counts for."
      >
        <ProfileForm timezones={timezones} />
      </Section>
      <Section title="Appearance" description="Saved in this browser.">
        <ThemePicker />
      </Section>
      <RealAccountOnly>
        <Section title="Sign-in methods" description="Ways to access this account.">
          <SignInMethods />
        </Section>
        <Section title="Password" description="Changing it signs out your other devices.">
          <PasswordSettings />
        </Section>
      </RealAccountOnly>
      <Section title="Active sessions" description="Browsers signed in to your account.">
        <SessionList />
      </Section>
      <Section
        title="Privacy"
        description="Choose what other programs and an AI model may use. LiiV itself always shows you everything."
      >
        <PrivacySettings />
      </Section>
      <Section title="Export your data" description="Take a copy with you, whenever you want.">
        <ExportData />
      </Section>
      <RealAccountOnly>
        <Section title="Delete account" description="Removes you and all your data from LiiV.">
          <DeleteAccount />
        </Section>
      </RealAccountOnly>
    </>
  );
}
