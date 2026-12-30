<div align="center">

# LiiV

**Your coding, fitness, sleep, reading and work in one private dashboard, with an API to build on.**

[![CI](https://img.shields.io/github/actions/workflow/status/AkshadGiri/LiiV/ci.yml?branch=main&label=CI)](https://github.com/AkshadGiri/LiiV/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/website?url=https%3A%2F%2Fliiv.onrender.com&label=demo)](https://liiv.onrender.com)
[![Node.js](https://img.shields.io/badge/node-22.12%2B-339933)](package.json)
[![License](https://img.shields.io/github/license/AkshadGiri/LiiV)](LICENSE)

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="apps/web/public/previews/overview-dark.webp">
  <img src="docs/demo.webp" alt="A tour of LiiV: the overview with five totals and a chart of records per day, the sleep page, a list of findings, and an answer to the question How much did I sleep last week?" width="880">
</picture>

<sub>Demo workspace. Every record shown is simulated.</sub>

</div>

## Why

Your commits are on GitHub, your meetings in a calendar, your sleep in one app and your runs in another. Each knows one part of
your day and has its own format, so none of them can tell you:

- whether you read more in weeks when you sleep well;
- which weekday you get the most focus time;
- what changed this month compared with the last one.

LiiV (Life Intelligence & Integration Vault) gives all of it the same shape in one place. You can look at it, ask about it, build
on it, take it with you or delete it.

## Try it in your browser

**[liiv.onrender.com](https://liiv.onrender.com)** opens a private demo workspace with simulated data: choose **Explore dashboard**.
You need no account, and it expires after 24 hours. The site sleeps when nobody uses it, so the first visit can take about a
minute.

## What it does

| Area             | What you get                                                                                                                              |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Integrations** | GitHub commits, pull requests and issues, and Google Calendar meetings and focus time. Synced every six hours or on demand                |
| **Your entries** | Forms for workouts, sleep, reading, tasks, focus and learning. CSV import for workouts, sleep and reading, with a report per row and undo |
| **Dashboards**   | Totals, comparisons, trends and streaks per category, a calendar of the last 52 weeks, and your own dashboards from widgets               |
| **Timeline**     | Every record, with search, filters and sorting                                                                                            |
| **Insights**     | Changes, weekday patterns and links between habits, answers to questions in plain English, and a report every Monday                      |
| **Public API**   | 15 read-only endpoints, keys with permissions and expiry dates, an explorer and usage                                                     |
| **Webhooks**     | Signed messages about imports, syncs, reports and entries, with retries and a delivery log                                                |
| **Your data**    | Export as JSON or CSV, privacy controls per category, and account deletion that takes effect at once                                      |

It has dark and light themes and works on phones.

| Insights                                                      | Activity                                                      |
| ------------------------------------------------------------- | ------------------------------------------------------------- |
| ![Insights page](apps/web/public/previews/insights-dark.webp) | ![Activity page](apps/web/public/previews/activity-dark.webp) |

## Installation

You need Node.js 22.12 or newer, npm, and Docker with Compose.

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

Then open:

| Address                                  | What it is                                    |
| ---------------------------------------- | --------------------------------------------- |
| <http://localhost:3000>                  | LiiV                                          |
| <http://localhost:8035>                  | Mailpit, which catches every email LiiV sends |
| <http://localhost:3000/api/v1/docs>      | Public API reference                          |
| <http://localhost:4000/api/docs>         | Internal API reference                        |
| <http://localhost:4000/api/health/ready> | Health of the API, database and Redis         |

To run all of LiiV from production images instead, create `.env.production` as described in
[deployment](docs/deployment.md#docker), then:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build --wait
```

### Google and GitHub

LiiV works without them. The same credentials serve sign-in and the integrations, and both appear after you set them and restart
the API. For another address than `http://localhost:3000`, register the same paths there.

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

### Environment variables

`npm run setup:env` creates a working `.env`. [`.env.example`](.env.example) has a comment for each variable.

<details>
<summary>All variables</summary>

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

</details>

## Use the API

Create a key under **Developer API**, in your account or in a demo, then:

```bash
curl "https://liiv.onrender.com/api/v1/insights" \
  -H "Authorization: Bearer $LIIV_API_KEY"
```

This is a real answer for a demo workspace, shortened, with a key that may read coding and sleep:

```json
{
  "data": {
    "range": { "from": "2026-12-02", "to": "2026-12-31" },
    "findings": [
      {
        "id": "change-pullRequests",
        "kind": "change",
        "categories": ["CODING"],
        "title": "Pull requests up 60%",
        "detail": "8, compared with 5 from 2 Nov 2026 to 1 Dec 2026."
      }
    ],
    "sources": [{ "category": "SLEEP", "name": "Simulated demo data", "records": 29 }]
  }
}
```

Keys can only read, and only the categories you choose. Endpoints, limits and errors are in [public API](docs/api.md). To be told
when something happens, add a [webhook](docs/webhooks.md).

## How insights work

Fixed rules calculate every finding and answer, so they need no setup and no AI, and each one names the records it is based on.

To let a language model word the answers, install [Ollama](https://ollama.com), pull a model, set `OLLAMA_URL` and
`OLLAMA_MODEL`, and switch it on under **Settings → Privacy**. Only local models are accepted, so your records never go to an AI
company. Details are in [insights](docs/insights.md).

## Security and privacy

- Passwords use Argon2id. Sessions, API keys and email links are stored only as hashes.
- Access to Google and GitHub is encrypted with AES-256-GCM.
- Every query is limited to the signed-in user, and logs contain no personal data.
- The session cookie cannot be read by programs, lasts 30 days, and can be ended in Settings.
- Pages run only LiiV's own scripts.

Details and known weaknesses are in [security](docs/security.md). Please report a vulnerability privately, through **Security →
Report a vulnerability** on GitHub if it is available, and not in a public issue.

## How it is built

| Area    | Choice                                                                                    |
| ------- | ----------------------------------------------------------------------------------------- |
| Runtime | Node.js 24 (22.12 or newer), TypeScript 5.9                                               |
| API     | NestJS 11, Zod 4                                                                          |
| Web     | Next.js 16, React 19, Tailwind CSS 4, Radix UI, TanStack Query, React Hook Form, Recharts |
| Data    | PostgreSQL 16, Prisma 6, Redis 7, BullMQ 6                                                |
| Tests   | Jest 30, Supertest, Vitest 4, Playwright                                                  |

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

<details>
<summary>How a record travels through LiiV</summary>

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

Every record is one row in `activities` with the fields all records share, plus one row in a table for its type, such as
`sleep_records`. `daily_metrics` holds the totals per day and is updated in the same transaction. The full diagram is in
[database](docs/database.md).

</details>

<details>
<summary>Folders</summary>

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

</details>

The decisions and their reasons are in [architecture](docs/architecture.md).

## Commands

| Command                                       | What it does                            |
| --------------------------------------------- | --------------------------------------- |
| `npm run dev`                                 | Start the API and web app in watch mode |
| `npm run build`                               | Production build                        |
| `npm run lint` / `typecheck` / `format:check` | Static checks                           |
| `npm run infra:down`                          | Stop the containers, keeping their data |
| `npm run db:backup` / `db:restore`            | Save or restore a database              |

The browser tests also need Chrome.

| Command                    | What it runs                                                                             |
| -------------------------- | ---------------------------------------------------------------------------------------- |
| `npm run test:unit`        | Unit tests, no services needed                                                           |
| `npm run test:web`         | Web component tests                                                                      |
| `npm run test:integration` | API tests with real PostgreSQL and Redis, in the database `liiv_test` (needs `infra:up`) |
| `npm run test:e2e`         | Browser tests in Chrome (needs `infra:up` and a running app)                             |

| Database command                            | What it does                                                |
| ------------------------------------------- | ----------------------------------------------------------- |
| `npm run db:deploy`                         | Apply the migrations in `prisma/migrations`                 |
| `npm run db:migrate -- --name what_changed` | Create a migration after you edit `prisma/schema.prisma`    |
| `npm run db:seed`                           | Add the list of sources. Safe to repeat, also in production |

## Deployment

The live site runs on the free plans of Render and Neon, which do not expire. The [deployment guide](docs/deployment.md) covers
that setup, email, backups, running it with Docker, and a design for AWS.

## Limits

- The live site sleeps, so syncs and reports can be some hours late there.
- Manual entries can be deleted, but not edited.
- There is no two-factor authentication.
- Watches, fitness apps and Health Connect are not connected. Use a CSV file.
- Importing a real event from Google Calendar and a real Ollama model have not been checked by hand. Automated tests cover both
  with stand-ins.
- While the Google app is in testing mode, only listed test users can use it, and Google ends their calendar access after seven days.

## Troubleshooting

<details>
<summary>Common problems and their fixes</summary>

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

</details>

## Documentation

| Guide                                | What it covers                                  |
| ------------------------------------ | ----------------------------------------------- |
| [Architecture](docs/architecture.md) | The parts of LiiV and the reasons for them      |
| [Database](docs/database.md)         | Tables, relations and daily totals              |
| [Public API](docs/api.md)            | Keys, permissions, endpoints, limits and errors |
| [Webhooks](docs/webhooks.md)         | Events, signatures and retries                  |
| [Integrations](docs/integrations.md) | GitHub, Google Calendar and CSV formats         |
| [Insights](docs/insights.md)         | The rules behind findings, answers and reports  |
| [Security](docs/security.md)         | Protections and known weaknesses                |
| [Deployment](docs/deployment.md)     | Render and Neon, Docker, backups and AWS        |
| [Development](docs/development.md)   | Conventions, tests and working on the code      |

## Roadmap

Ideas for later, none of them started: editing entries, two-factor authentication, more sources, and a mobile app that reads Health
Connect.

## Contributing

1. Open an issue first if the change is larger than a fix.
2. Create a branch and follow the conventions in [development](docs/development.md).
3. Add a test, and a migration if the schema changes.
4. Run `npm run format:check`, `npm run lint`, `npm run typecheck` and `npm test`.
5. Open a pull request that says what changes for the user.

If LiiV is useful to you, a star on the repository helps other people find it.

## License

[MIT](LICENSE)
