import Link from 'next/link';
import {
  CalendarDays,
  FileSpreadsheet,
  GitBranch,
  type LucideIcon,
  PencilLine,
} from 'lucide-react';
import { SOURCE_URL } from '@/lib/site';
import { Preview } from './preview';
import { SiteSection } from './site-section';

const link = 'text-accent underline underline-offset-4';

const STEPS = [
  {
    title: 'Bring your data in',
    text: 'Connect GitHub and Google Calendar, import a CSV file, or type an entry yourself.',
  },
  {
    title: 'LiiV puts it in one shape',
    text: 'Every commit, run, night and chapter becomes a record with the same fields and one clock. Duplicates are left out.',
  },
  {
    title: 'Look at it, or build on it',
    text: 'Open the dashboards, ask a question in plain English, or fetch the same numbers with an API key.',
  },
];

export function HowItWorks() {
  return (
    <SiteSection
      id="how-it-works"
      title="How LiiV works"
      description="Your apps each know one part of your day. LiiV lines the parts up."
    >
      <ol className="space-y-8">
        {STEPS.map(({ title, text }, index) => (
          <li key={title} className="flex gap-5">
            <span
              aria-hidden
              className="flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold tabular-nums"
            >
              {index + 1}
            </span>
            <div>
              <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
              <p className="mt-1 max-w-xl text-muted">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </SiteSection>
  );
}

const SOURCES: { icon: LucideIcon; name: string; text: string }[] = [
  { icon: GitBranch, name: 'GitHub', text: 'Commits, pull requests and issues' },
  { icon: CalendarDays, name: 'Google Calendar', text: 'Finished meetings and focus time' },
  { icon: FileSpreadsheet, name: 'CSV files', text: 'Workouts, sleep and reading' },
  {
    icon: PencilLine,
    name: 'By hand',
    text: 'Workouts, sleep, reading, tasks, focus and learning',
  },
];

export function Sources() {
  return (
    <SiteSection
      id="integrations"
      title="Where records come from"
      description="Connected accounts are checked every six hours while LiiV is awake, or whenever you press sync."
    >
      <ul className="divide-y rounded-lg border bg-surface">
        {SOURCES.map(({ icon: Icon, name, text }) => (
          <li key={name} className="flex items-start gap-4 px-5 py-4">
            <Icon className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
            <div className="grid flex-1 gap-x-6 sm:grid-cols-[10rem_minmax(0,1fr)]">
              <span className="font-semibold">{name}</span>
              <span className="text-muted">{text}</span>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted">
        Health Connect is planned. Android shares its data only with apps on the phone, so it needs
        a LiiV mobile app first.
      </p>
    </SiteSection>
  );
}

export function Features() {
  return (
    <section id="features" className="scroll-mt-16 border-t py-16 lg:py-20">
      <h2 className="max-w-2xl text-3xl font-semibold tracking-tight text-balance">
        See how the parts of your day move together
      </h2>
      <div className="mt-10">
        <Preview
          name="overview"
          alt="Overview page with totals per category and a chart of records per day"
        />
        <p className="mt-4 max-w-2xl">
          <strong className="font-semibold">Overview.</strong>{' '}
          <span className="text-muted">
            Totals for any period next to the one before, a chart per day and your latest records.
            Coding, fitness, sleep, reading and productivity each have their own page too.
          </span>
        </p>
      </div>
      <div className="mt-14 grid gap-10 lg:grid-cols-2">
        <div>
          <Preview
            name="insights"
            alt="Insights page listing changes and weekday patterns with their numbers"
          />
          <p className="mt-4">
            <strong className="font-semibold">Insights that show their numbers.</strong>{' '}
            <span className="text-muted">
              Changes, weekday patterns and links between habits, a report every Monday, and answers
              to questions about your records. Fixed rules calculate them, not guesses.
            </span>
          </p>
        </div>
        <div>
          <Preview
            name="activity"
            alt="Activity page with a calendar of the last 52 weeks and a timeline"
          />
          <p className="mt-4">
            <strong className="font-semibold">A year at a glance.</strong>{' '}
            <span className="text-muted">
              Pick a day in the calendar to open it in the timeline, search by title, or arrange
              your own dashboards from widgets.
            </span>
          </p>
        </div>
      </div>
      <p className="mt-6 text-sm text-muted">
        Screenshots of a demo workspace with simulated data.
      </p>
    </section>
  );
}

const PROMISES = [
  {
    title: 'You decide what leaves',
    text: 'Choose for each category whether API keys and webhooks may see it.',
  },
  {
    title: 'You can leave with everything',
    text: 'Download all of it as JSON or CSV. Deleting your account takes effect at once.',
  },
  {
    title: 'Access is locked away',
    text: 'Access to connected accounts is encrypted. Passwords and API keys are stored only as hashes.',
  },
  {
    title: 'Nobody else profits from it',
    text: 'No advertising, no trackers, no selling, and your records are not sent to an AI company.',
  },
];

export function Privacy() {
  return (
    <SiteSection
      id="privacy"
      title="Personal data, treated as personal"
      description="LiiV holds sensitive things, such as how you sleep. These are the rules it follows."
    >
      <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
        {PROMISES.map(({ title, text }) => (
          <div key={title}>
            <dt className="font-semibold">{title}</dt>
            <dd className="mt-1 text-muted">{text}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-8">
        <Link href="/privacy" className={link}>
          Read the privacy policy
        </Link>
      </p>
    </SiteSection>
  );
}

const INCLUDED = [
  'All dashboards, insights and weekly reports',
  'GitHub and Google Calendar connections',
  'CSV files up to 2 MB and 10,000 rows',
  '20 API keys with 120 requests per minute each',
  'Webhooks, exports and privacy controls',
];

export function Pricing() {
  return (
    <SiteSection
      id="pricing"
      title="Free, with nothing held back"
      description="There is no paid plan and LiiV never asks for a card."
    >
      <p className="text-5xl font-semibold tracking-tighter">$0</p>
      <ul className="mt-6 space-y-2">
        {INCLUDED.map((item) => (
          <li key={item} className="flex gap-3">
            <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-accent" />
            {item}
          </li>
        ))}
      </ul>
      <p className="mt-6 max-w-xl text-muted">
        LiiV runs on free hosting, so the first visit after a quiet time can take about a minute.
        You can also{' '}
        <a href={SOURCE_URL} className={link}>
          run it yourself
        </a>
        .
      </p>
    </SiteSection>
  );
}

const QUESTIONS = [
  {
    question: 'Do I have to connect an account?',
    answer:
      'No. You can use LiiV with entries you type or files you import. The demo needs no account at all.',
  },
  {
    question: 'Can LiiV change anything in my GitHub or calendar?',
    answer:
      'LiiV only reads. Calendar access is read-only. GitHub offers no read-only access to private repositories, so if you include those, its consent page also mentions write access that LiiV does not use.',
  },
  {
    question: 'Does it use AI?',
    answer:
      'Not on this site. Fixed rules calculate insights and answers, so every number can be traced to your records. If you run LiiV yourself, you can add a language model on your own computer to word them.',
  },
  {
    question: 'Can I import from my watch or fitness app?',
    answer:
      'If the app can export your data, you can put it in the CSV format shown on the Integrations page. There is no direct connection to watches or fitness apps yet.',
  },
  {
    question: 'What happens when I delete my account?',
    answer:
      'All your records, keys and connections are deleted immediately. It cannot be undone, so export your data first if you want to keep it.',
  },
];

export function Faq() {
  return (
    <SiteSection id="faq" title="Questions" description="Short answers to what people ask first.">
      <div className="divide-y border-y">
        {QUESTIONS.map(({ question, answer }) => (
          <details key={question} className="group py-4">
            <summary className="cursor-pointer rounded font-semibold marker:text-muted">
              {question}
            </summary>
            <p className="mt-2 max-w-xl text-muted">{answer}</p>
          </details>
        ))}
      </div>
    </SiteSection>
  );
}
