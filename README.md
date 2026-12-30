# LiiV

**Life Intelligence & Integration Vault**

_Your Entire Life. One Intelligent API._ Connect your data. Understand your life.

**[Open LiiV](https://liiv.onrender.com)** and choose "Explore dashboard" for a demo with simulated data. No account is needed. The
site sleeps when nobody uses it, so the first visit can take about a minute.

![The overview page of a demo workspace](apps/web/public/previews/overview-dark.webp)

## Overview

LiiV collects your coding, fitness, sleep, reading and productivity records from separate sources and puts them into one store
that you own. You get dashboards, insights and weekly reports over all of it, and an API to use the same data in your own
programs.

### The problem

Your commits are on GitHub, your meetings in a calendar, your sleep in one app and your runs in another. Each knows one part of
your day, has its own format, and none can tell you whether you read more in weeks when you sleep well.

### The vision

One private place where every part of your day has the same shape. You can look at it, ask about it, build on it, take it with
you or delete it, and nobody else earns money with it.

## Features

- **Integrations:** GitHub (commits, pull requests, issues) and Google Calendar (meetings, focus time), synced every six hours or
  on demand
- **CSV import** for workouts, sleep and reading, with a report per row, duplicate detection and undo
- **Manual entries** for workouts, sleep, reading, tasks, focus and learning
- **Dashboards** per category with totals, comparisons, trends and streaks, a calendar of the last 52 weeks, and custom dashboards
  from widgets
- **Timeline** with search, filters, sorting and pages
- **Insights:** changes, weekday patterns and links between habits, answers to questions in plain English, and a report every
  Monday. Fixed rules calculate them. A local language model can word them if you want
- **Public API:** 15 read-only endpoints, keys with permissions and expiry dates, an explorer, code examples and usage
- **Webhooks:** signed messages about imports, syncs, reports and entries, with retries and a delivery log
- **Your data:** export as JSON or CSV, privacy controls per category, and account deletion that takes effect at once
- **Accounts:** email and password, Google and GitHub sign-in, active sessions, notifications
- **Demo mode:** a private workspace with simulated data, always labelled, that expires after 24 hours
- **Landing, privacy and terms pages**, dark and light themes, and layouts for phones

## Screenshots

| Insights                                                      | Activity                                                      |
| ------------------------------------------------------------- | ------------------------------------------------------------- |
| ![Insights page](apps/web/public/previews/insights-dark.webp) | ![Activity page](apps/web/public/previews/activity-dark.webp) |

All screenshots show simulated demo data.

## Tech stack

| Area    | Choice                                                                                    |
| ------- | ----------------------------------------------------------------------------------------- |
| Runtime | Node.js 24 (22.12 or newer), TypeScript 5.9                                               |
| API     | NestJS 11, Zod 4                                                                          |
| Web     | Next.js 16, React 19, Tailwind CSS 4, Radix UI, TanStack Query, React Hook Form, Recharts |
| Data    | PostgreSQL 16, Prisma 6, Redis 7, BullMQ 6                                                |
| Tests   | Jest 30, Supertest, Vitest 4, Playwright                                                  |

## Architecture

```mermaid
flowchart LR
  Browser --> Web[Next.js web app]
  Programs[Your scripts and apps] -- "API key" --> Web
  Web -- "/api proxy" --> API[NestJS API]
  API --> PG[(PostgreSQL)]
  API -- "cache, limits" --> Redis[(Redis)]
  API --> SMTP[SMTP server]
  API <-- "BullMQ jobs" --> Redis
  API --> Providers[Google / GitHub]
  API -. optional .-> Ollama[Local model]
  Shared["@liiv/shared<br/>Zod contracts"] -.-> API
  Shared -.-> Web
```

Decisions and their reasons are in [architecture](docs/architecture.md).

### Data flow

```mermaid
flowchart LR
  GitHub --> Sync[Sync job]
  Calendar[Google Calendar] --> Sync
  CSV[CSV file] --> Import[Import job]
  Form[Manual entry] --> Writer
  Sync --> Writer[ActivityWriter: same shape, no duplicates]
  Import --> Writer
  Writer --> Activities[(Activities)]
  Writer --> Totals[(Daily totals)]
  Activities --> Privacy{Privacy controls}
  Totals --> Dashboards
  Totals --> Insights
  Activities --> Timeline
  Totals --> Privacy
  Privacy --> PublicAPI[Public API]
  Privacy --> Webhooks
```

### Database

Every record is one row in `activities` with the fields all records share, plus one row in a table for its type, such as
`sleep_records`. `daily_metrics` holds the totals per day and is updated in the same transaction. The full diagram is in
[database](docs/database.md).

### Folder structure

```text
apps/api          NestJS API, with its Dockerfile
apps/web          Next.js web app, with its Dockerfile
packages/shared   Zod schemas and types shared by API and clients
packages/config   Base TypeScript configuration
prisma            Schema, migrations, seed
scripts           Environment setup, backup and restore
tests/e2e         Playwright browser tests
docs              Guides, see below
```

## Installation

### Prerequisites

Node.js 22.12 or newer, npm, and Docker with Compose. Browser tests also need Chrome.

### Steps

```bash
git clone https://github.com/AkshadGiri/LiiV.git
cd LiiV
npm install
npm run setup:env     # creates .env, or adds a missing ENCRYPTION_KEY
npm run infra:up      # PostgreSQL 5442, Redis 6389, Mailpit 1035/8035
npm run db:generate
npm run db:deploy     # migrations
npm run db:seed       # reference data
npm run dev
```

- Web app: <http://localhost:3000>
- Outgoing mail (Mailpit): <http://localhost:8035>
- Health: <http://localhost:4000/api/health/ready>
- Public API reference: <http://localhost:3000/api/v1/docs>
- Internal API reference: <http://localhost:4000/api/docs>

### Environment variables

`.env.example` has a comment for each one.

| Variable                                   | Purpose                                                                                             |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`, `REDIS_URL`                | Connection strings (required)                                                                       |
| `WEB_ORIGIN`                               | The one browser origin allowed by CORS (required)                                                   |
| `API_PORT`                                 | API port, default `4000`                                                                            |
| `TRUST_PROXY_HOPS`                         | Trusted proxies in front of the API: `1` behind the web app, more behind other proxies, default `0` |
| `LOG_LEVEL`                                | Pino log level, default `info`                                                                      |
| `SMTP_URL`, `MAIL_FROM`                    | Outgoing mail. Without `SMTP_URL`, no mail is sent                                                  |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Enable Google sign-in and Google Calendar                                                           |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Enable GitHub sign-in and the GitHub integration                                                    |
| `ENCRYPTION_KEY`                           | Encrypts provider tokens and webhook secrets: 32 bytes in base64. Both are off without it           |
| `OLLAMA_URL`, `OLLAMA_MODEL`               | Optional local language model. Insights work without it                                             |
| `WEBHOOKS_ALLOW_LOCAL`                     | `true` lets webhooks reach private addresses. Only for a LiiV you use alone                         |
| `RUN_WORKERS`                              | `false` stops this API process from running background jobs, default `true`                         |
| `QUEUE_PREFIX`                             | Redis key prefix for jobs. Change it only if installations share a Redis                            |
| `API_INTERNAL_URL`                         | Where the web server reaches the API. Read at build time for the proxy                              |
| `CONTACT_EMAIL`                            | Shown on the privacy and terms pages. Without it, they link to the issue tracker                    |
| `BACKUP_DATABASE_URL`                      | The database that `npm run db:backup` saves, instead of `DATABASE_URL`                              |

### Docker

`docker-compose.yml` runs only the services for development. To run all of LiiV from production images, create
`.env.production` as described in [deployment](docs/deployment.md#docker), then:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build --wait
```

### Migrations and seed

- `npm run db:deploy` applies the migrations in `prisma/migrations`.
- `npm run db:migrate -- --name what_changed` creates one after you edit `prisma/schema.prisma`.
- `npm run db:seed` adds the list of sources. It is safe to repeat, also in production. Demo records are not seeded: each demo
  generates its own.

## Commands

| Command                                       | What it does                            |
| --------------------------------------------- | --------------------------------------- |
| `npm run dev`                                 | Start the API and web app in watch mode |
| `npm run build`                               | Production build                        |
| `npm run lint` / `typecheck` / `format:check` | Static checks                           |
| `npm run infra:down`                          | Stop the containers, keeping their data |
| `npm run db:backup` / `db:restore`            | Save or restore a database              |

### Testing

| Command                    | What it runs                                                                             |
| -------------------------- | ---------------------------------------------------------------------------------------- |
| `npm run test:unit`        | Unit tests, no services needed                                                           |
| `npm run test:web`         | Web component tests                                                                      |
| `npm run test:integration` | API tests with real PostgreSQL and Redis, in the database `liiv_test` (needs `infra:up`) |
| `npm run test:e2e`         | Browser tests in Chrome (needs `infra:up` and a running app)                             |

More in [development](docs/development.md).

## Using LiiV

### Public API

Create a key under **Developer API**, then:

```bash
curl "http://localhost:3000/api/v1/activities/daily" \
  -H "Authorization: Bearer $LIIV_API_KEY"
```

Permissions, endpoints, limits and errors are in [public API](docs/api.md). To be told when something happens, add a
[webhook](docs/webhooks.md).

### Authentication

The web app uses a session cookie that programs cannot read. It lasts 30 days and can be ended in Settings. Programs use API keys,
which can only read. Sign-in with Google and GitHub appears once their credentials are set.

### Integration setup

The same credentials serve sign-in and the integrations. Both appear once the credentials are set and the API is restarted. For
another address than `http://localhost:3000`, register the same paths there.

1. **Google:** create an OAuth client of type "Web application" in the
   [Google Cloud console](https://console.cloud.google.com/apis/credentials) with these redirect URIs:
   `http://localhost:3000/api/auth/oauth/google/callback` and
   `http://localhost:3000/api/integrations/google_calendar/callback`. Then enable the
   [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) in the
   same project.
2. **GitHub:** create an [OAuth app](https://github.com/settings/developers) with these callback URLs (use
   **Add callback URL** for the second one). GitHub compares them exactly:
   `http://localhost:3000/api/auth/oauth/github/callback` and
   `http://localhost:3000/api/integrations/github/callback`.
3. Put the client IDs and secrets in `.env`.

What each integration reads, the CSV formats and the limits are in [integrations](docs/integrations.md).

### AI configuration

Insights need no setup and no AI. To let a language model word the answers, install [Ollama](https://ollama.com), pull a model, set
`OLLAMA_URL` and `OLLAMA_MODEL`, and switch it on under **Settings → Privacy**. Only local models are accepted, so records never
go to an AI company. Automated tests use a stand-in for Ollama. See [insights](docs/insights.md).

## Deployment

The live site runs on the free plans of Render and Neon, which do not expire. The [deployment guide](docs/deployment.md) covers
that setup, email, backups, running it with Docker, and a design for AWS.

## Security

Passwords use Argon2id. Sessions, API keys and email links are stored only as hashes, and provider access is encrypted with
AES-256-GCM. Pages run only LiiV's own scripts. Every query is limited to the signed-in user, and logs contain no personal data.
Details and known weaknesses are in [security](docs/security.md). Please report a vulnerability privately, through **Security →
Report a vulnerability** on GitHub if it is available, and not in a public issue.

## Documentation

[Architecture](docs/architecture.md) · [API](docs/api.md) · [Database](docs/database.md) · [Security](docs/security.md) ·
[Integrations](docs/integrations.md) · [Insights](docs/insights.md) · [Webhooks](docs/webhooks.md) ·
[Deployment](docs/deployment.md) · [Development](docs/development.md)

## Troubleshooting

- **`Invalid environment configuration`**: run `npm run setup:env`, then compare `.env` with `.env.example`.
- **Readiness returns 503**: the message names the unavailable service. Run `npm run infra:up`.
- **The first requests after a start are slow on Windows**: use `127.0.0.1` instead of `localhost` in
  `DATABASE_URL` and `REDIS_URL`.
- **An integration says "Not set up"**: set its client ID and secret and `ENCRYPTION_KEY` (run
  `npm run setup:env`), then restart the API.
- **Port 3000 is taken**: set `WEB_ORIGIN=http://localhost:3100` in `.env`, then run `npm run dev -w @liiv/api` and, in
  a second terminal, `npm run dev -w @liiv/web -- -p 3100`. The API rejects requests from any other origin.
- **`database "liiv_test" does not exist`**: the test database is created with the volume. Create it with
  `docker compose exec postgres createdb -U liiv liiv_test`.
- **The live site takes a minute to open**: the free host stopped it after 15 quiet minutes. It is faster afterwards.
- **No email arrives in production**: the API log says "Mail is not configured" or names the error. `ETLS` means that the mail
  server does not offer encryption.

## Known limitations

- The live site sleeps, so syncs and reports can be some hours late there.
- Manual entries can be deleted, but not edited.
- There is no two-factor authentication.
- Watches, fitness apps and Health Connect are not connected. Use a CSV file.
- Importing a real event from Google Calendar and a real Ollama model have not been checked by hand. Automated tests cover both
  with stand-ins.
- While the Google app is in testing mode, only listed test users can use it, and Google ends their calendar access after seven days.

## Roadmap

Finished: accounts, activities and dashboards, demo mode, integrations, public API and developer portal, insights, data ownership,
and the launch with landing page, production images and guides.

Ideas for later, none of them started: editing entries, two-factor authentication, more sources, and a mobile app that reads Health
Connect.

## Contributing

1. Open an issue first if the change is larger than a fix.
2. Create a branch and follow the conventions in [development](docs/development.md).
3. Add a test, and a migration if the schema changes.
4. Run `npm run format:check`, `npm run lint`, `npm run typecheck` and `npm test`.
5. Open a pull request that says what changes for the user.

## License

[MIT](LICENSE)
