import type { Metadata } from 'next';
import Link from 'next/link';
import { Clause, LegalPage } from '@/features/site/legal-page';
import { contact } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'What LiiV stores about you, why, who else handles it and how to delete it.',
};

export default function PrivacyPage() {
  const { label, href } = contact();
  return (
    <LegalPage
      title="Privacy policy"
      intro="LiiV keeps your personal records in one place for you. This page says what is stored, why, who else handles it and how you remove it. LiiV does not sell your data, show advertising or use analytics trackers."
    >
      <Clause title="What LiiV stores">
        <ul>
          <li>
            <strong>Your account:</strong> name, email address, timezone and settings. A password is
            stored only as an Argon2id hash. If you sign in with Google or GitHub, LiiV stores the
            ID of that account.
          </li>
          <li>
            <strong>Your records:</strong> what you enter, import from a file, or bring in from a
            connected account. This can include sleep and workouts, which say something about your
            health. LiiV holds them only because you add them.
          </li>
          <li>
            <strong>What you create:</strong> dashboards, questions and their answers, weekly
            reports, notifications, webhooks and API keys. Keys are stored only as hashes.
          </li>
          <li>
            <strong>Your sessions:</strong> the browser name and the times you signed in and were
            last active, so that you can recognize and end them in Settings.
          </li>
          <li>
            <strong>API use:</strong> path, status, duration and time of requests made with your
            keys.
          </li>
        </ul>
        <p>
          Your IP address is used to limit repeated requests. LiiV keeps it only as a hash, for at
          most about an hour. The hosting provider may keep addresses in its own logs.
        </p>
      </Clause>

      <Clause title="Accounts you connect">
        <ul>
          <li>
            <strong>GitHub:</strong> your commits, pull requests and issues. Private repositories
            are included only if you choose so when connecting.
          </li>
          <li>
            <strong>Google Calendar:</strong> finished meetings with at least two people and focus
            time from your primary calendar. LiiV asks for read-only access and stores the title,
            the times and the length of an event. It skips private events.
          </li>
        </ul>
        <p>
          The access LiiV receives is stored encrypted. When you disconnect an account, LiiV deletes
          that access and asks the provider to withdraw it. You choose whether the imported records
          go too.
        </p>
        <p>
          LiiV&apos;s use and transfer of information received from Google APIs to any other app
          will adhere to the{' '}
          <a href="https://developers.google.com/terms/api-services-user-data-policy">
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements. It is used only to show you your own records and
          the features built on them. It is not used for advertising or to train AI models.
        </p>
      </Clause>

      <Clause title="Why it is used">
        <p>
          Your data is used to run the features you see: dashboards, insights, reports, the API and
          webhooks, and to keep your account safe. Insights are calculated by fixed rules on
          LiiV&apos;s own server. Your records are not sent to an AI company.
        </p>
      </Clause>

      <Clause title="Who else handles it">
        <ul>
          <li>
            <strong>Render</strong> hosts the website and the background jobs, in Singapore.
          </li>
          <li>
            <strong>Neon</strong> hosts the database, in Singapore.
          </li>
          <li>
            <strong>Brevo</strong> delivers emails such as password resets, if this site sends
            email.
          </li>
          <li>
            <strong>Google and GitHub</strong>, only if you sign in with them or connect them.
          </li>
          <li>
            <strong>Programs you choose</strong>, if you give them an API key or add a webhook. In
            Settings you decide which categories they may receive.
          </li>
        </ul>
        <p>
          Your data is otherwise shared only if the law requires it. The person who runs this site
          can technically reach the database, and does so only to keep the service working.
        </p>
      </Clause>

      <Clause title="Cookies">
        <p>
          LiiV sets one cookie that keeps you signed in, for up to 30 days, and a short-lived one
          while you sign in with or connect Google or GitHub. Your browser also remembers whether
          you prefer the light or dark theme. None of them follows you to other sites.
        </p>
      </Clause>

      <Clause title="How long it is kept">
        <ul>
          <li>Your account and records: until you delete them.</li>
          <li>API requests, webhook deliveries and revoked keys: 30 days.</li>
          <li>Notifications and finished syncs: 90 days.</li>
          <li>Demo workspaces: deleted soon after they expire, 24 hours after they start.</li>
        </ul>
        <p>
          The background clean-up pauses while the site is asleep, so removal can take a little
          longer. A security log without names, addresses or other personal details stays after an
          account is deleted.
        </p>
      </Clause>

      <Clause title="Your choices">
        <p>
          In <Link href="/settings">Settings</Link> you can correct your details, download
          everything as JSON or CSV, choose what programs may read, and delete your account.
          Deletion takes effect at once and cannot be undone. Backups made earlier can still hold a
          copy until they are deleted. For anything else, including a complaint, use the contact
          below. You can also contact the data protection authority where you live.
        </p>
      </Clause>

      <Clause title="Security">
        <p>
          Connections use HTTPS, provider access is encrypted, and every request is checked against
          your account. No service can promise perfect security, so use a password that you use
          nowhere else.
        </p>
      </Clause>

      <Clause title="Age">
        <p>LiiV is not meant for anyone under 16.</p>
      </Clause>

      <Clause title="Changes and contact">
        <p>
          If this policy changes, the date at the top changes with it. Questions and requests go to{' '}
          <a href={href}>{label}</a>.
          {href.startsWith('https') && ' It is public, so leave personal details out of it.'}
        </p>
      </Clause>
    </LegalPage>
  );
}
