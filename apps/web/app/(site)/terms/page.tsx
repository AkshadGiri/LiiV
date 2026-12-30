import type { Metadata } from 'next';
import Link from 'next/link';
import { Clause, LegalPage } from '@/features/site/legal-page';
import { contact, SOURCE_URL } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Terms and conditions',
  description: 'The rules for using LiiV.',
};

export default function TermsPage() {
  const { label, href } = contact();
  return (
    <LegalPage
      title="Terms and conditions"
      intro="These terms are an agreement between you and the person who runs this LiiV site. By creating an account, or using the demo or the API, you accept them. If you do not agree, please do not use LiiV."
    >
      <Clause title="What LiiV is">
        <p>
          LiiV collects records about your coding, fitness, sleep, reading and productivity from
          sources you choose, and gives them back to you as dashboards, insights and an API. It is a
          personal project, offered free of charge.
        </p>
      </Clause>

      <Clause title="Your account">
        <ul>
          <li>You must be at least 16 years old.</li>
          <li>
            Use an email address that belongs to you, and keep your password and API keys secret.
          </li>
          <li>
            You are responsible for what happens through your account and keys. If you think someone
            else has access, change your password, end other sessions and revoke your keys.
          </li>
        </ul>
      </Clause>

      <Clause title="Your data stays yours">
        <p>
          You keep all rights to your records. You allow LiiV to store and process them only as
          needed to provide the service to you. The <Link href="/privacy">privacy policy</Link>{' '}
          explains the details. You can export or delete everything at any time.
        </p>
      </Clause>

      <Clause title="What is not allowed">
        <ul>
          <li>Adding records about other people without a right to do so.</li>
          <li>Trying to reach data that is not yours, or to get around limits or security.</li>
          <li>Overloading the service, or using it to send unwanted requests through webhooks.</li>
          <li>Using LiiV for anything illegal.</li>
        </ul>
        <p>
          Found a security problem? Please report it privately before telling others, and do not
          look at anyone else&apos;s data.
        </p>
      </Clause>

      <Clause title="Connected services">
        <p>
          If you connect GitHub or Google Calendar, their own terms apply to your use of them. They
          can change or limit access at any time, and LiiV cannot promise that a connection keeps
          working.
        </p>
      </Clause>

      <Clause title="Not medical advice">
        <p>
          Sleep, fitness and other insights describe the numbers you recorded. A link between two
          habits does not show that one causes the other. Do not use LiiV to diagnose or treat a
          health problem. Ask a professional.
        </p>
      </Clause>

      <Clause title="Availability">
        <p>
          LiiV runs on free hosting. It can be slow to start, unavailable or changed without notice,
          and it may be discontinued. Keep your own copy of anything you cannot afford to lose. The
          export in Settings is made for that.
        </p>
      </Clause>

      <Clause title="Ending the agreement">
        <p>
          You can delete your account at any time in Settings. An account that breaks these terms or
          endangers the service can be suspended or deleted. Where possible, you will be told first
          and given time to export your data.
        </p>
      </Clause>

      <Clause title="Software licence">
        <p>
          LiiV&apos;s <a href={SOURCE_URL}>source code</a> is available under the MIT licence, which
          applies to the code separately from these terms.
        </p>
      </Clause>

      <Clause title="Liability">
        <p>
          LiiV is provided as it is, without a promise that it is free of errors or fits a
          particular purpose. As far as the law allows, the person who runs it is not liable for
          lost data, lost profit or indirect damage from using it. Nothing here limits rights that
          the law does not allow to be limited, such as your rights as a consumer.
        </p>
      </Clause>

      <Clause title="Changes and contact">
        <p>
          If these terms change, the date at the top changes with them, and continuing to use LiiV
          means that you accept the new version. Questions go to <a href={href}>{label}</a>.
          {href.startsWith('https') && ' It is public, so leave personal details out of it.'}
        </p>
      </Clause>
    </LegalPage>
  );
}
