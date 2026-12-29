# LiiV

**Life Intelligence & Integration Vault**: _Your Entire Life. One Intelligent API._

LiiV is a personal data platform. It collects coding, fitness, sleep, reading and productivity
records from separate sources and normalizes them into one store you own, with dashboards and a
public API over it.

> **Status: phase 7 of 8.** You can connect GitHub and Google Calendar, import CSV files, record
> activity by hand, explore it all in dashboards, ask questions about it, read it through the public API, and
> export or delete everything. The landing page and deployment guide are not built yet. See the
> [roadmap](#roadmap).

## What works today

- Export of everything as JSON, or of all records as CSV, and account deletion that takes effect at once
- Privacy controls: choose per category what API keys and webhooks, and an AI model, may use
- Custom dashboards from five kinds of widgets, and a calendar of the last 52 weeks
- Signed webhooks for imports, syncs, reports and manual entries, with retries and a delivery log
- Notifications in the app about failed syncs, finished imports, weekly reports and expiring keys
- Insights: changes, weekday patterns and links between habits, each with its period and sources
- Questions about your records in plain English, and a weekly report every Monday. Fixed rules write both,
  free and without AI. A local [Ollama](https://ollama.com) model can word them if you want. Automated
  tests use a stand-in for it
- Public API v1: 15 read-only endpoints for your own data, with an OpenAPI document and Swagger UI
- API keys with permissions per category, expiry dates, rotation, revocation and a rate limit per key
- Developer portal: manage keys, try endpoints, copy cURL, JavaScript and Python examples, and see usage
- GitHub (commits, pull requests, issues) and Google Calendar (meetings, focus time): encrypted
  credentials, a sync every six hours or on demand, history and clear errors. Automated tests use
  stand-in servers
- CSV import for workouts, sleep and reading, with a report per row, duplicate detection and undo
- Background jobs with retries, exponential backoff and rate-limit handling
- Dashboards for coding, fitness, sleep, reading and productivity: totals compared with the previous
  period, trends, breakdowns and streaks, for up to 366 days
- Activity timeline with search, filters, sorting and pagination
- Manual entries for workouts, sleep, reading, tasks, focus and learning. They can be deleted, but not
  edited yet
- Demo mode: a private workspace with clearly labelled simulated data that expires after 24 hours
- Sign-up, login, email confirmation and password reset
- Google and GitHub sign-in (each needs its own OAuth credentials)
- Profile, timezone, theme, password and active-session management
- Responsive web app with dark and light themes
- NestJS API with validated configuration, structured logs, request IDs and one consistent
  response and error format
- Liveness and readiness endpoints that check PostgreSQL and Redis
- Normalized PostgreSQL schema for accounts, sessions, audit logs and all activity types
- Unit, component, integration (real PostgreSQL and Redis) and browser tests, and a CI workflow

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

Details and reasoning: [architecture](docs/architecture.md) · [integrations](docs/integrations.md) ·
[insights](docs/insights.md) · [public API](docs/api.md) · [webhooks](docs/webhooks.md) · [database](docs/database.md) · [security](docs/security.md)

| Area    | Choice                                                                                    |
| ------- | ----------------------------------------------------------------------------------------- |
| Runtime | Node.js 24 (22.12 or newer), TypeScript 5.9                                               |
| API     | NestJS 11, Zod 4                                                                          |
| Web     | Next.js 16, React 19, Tailwind CSS 4, Radix UI, TanStack Query, React Hook Form, Recharts |
| Data    | PostgreSQL 16, Prisma 6, Redis 7, BullMQ 6                                                |
| Tests   | Jest 30, Supertest, Vitest 4, Playwright                                                  |

## Getting started

You need Node.js 22.12+, npm, and Docker with Compose.

```bash
npm install
npm run setup:env     # creates .env, or adds a missing ENCRYPTION_KEY
npm run infra:up      # PostgreSQL 5442, Redis 6389, Mailpit 1035/8035
npm run db:generate
npm run db:deploy
npm run db:seed
npm run dev
```

- Web app: <http://localhost:3000>
- Outgoing mail (Mailpit): <http://localhost:8035>
- Health: <http://localhost:4000/api/health/ready>
- Public API reference: <http://localhost:3000/api/v1/docs>
- Internal API reference: <http://localhost:4000/api/docs>

### Environment variables

| Variable                                   | Purpose                                                                                   |
| ------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `DATABASE_URL`, `REDIS_URL`                | Connection strings (required)                                                             |
| `WEB_ORIGIN`                               | The one browser origin allowed by CORS (required)                                         |
| `API_PORT`                                 | API port, default `4000`                                                                  |
| `TRUST_PROXY_HOPS`                         | Trusted proxies in front of the API: `1` behind the web app, default `0`                  |
| `LOG_LEVEL`                                | Pino log level, default `info`                                                            |
| `SMTP_URL`, `MAIL_FROM`                    | Outgoing mail. Without `SMTP_URL`, no mail is sent                                        |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Enable Google sign-in and Google Calendar                                                 |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Enable GitHub sign-in and the GitHub integration                                          |
| `ENCRYPTION_KEY`                           | Encrypts provider tokens and webhook secrets: 32 bytes in base64. Both are off without it |
| `OLLAMA_URL`, `OLLAMA_MODEL`               | Optional local language model. Insights work without it                                   |
| `WEBHOOKS_ALLOW_LOCAL`                     | `true` lets webhooks reach private addresses. Only for a LiiV you use alone               |
| `RUN_WORKERS`                              | `false` stops this API process from running background jobs, default `true`               |
| `QUEUE_PREFIX`                             | Redis key prefix for jobs. Change it only if installations share a Redis                  |
| `API_INTERNAL_URL`                         | Where the web server reaches the API. Read at build time for the proxy                    |

### Google and GitHub

The same credentials serve sign-in and the integrations. Both appear once the credentials are set and
the API is restarted.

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

## Insights

Insights need no setup. What is calculated, its limits and how to add a local language model are in
[insights](docs/insights.md).

## Public API

Create a key under **Developer API**, then:

```bash
curl "http://localhost:3000/api/v1/activities/daily" \
  -H "Authorization: Bearer $LIIV_API_KEY"
```

Permissions, endpoints, limits and errors are in [public API](docs/api.md). To be told when something happens,
add a [webhook](docs/webhooks.md).

## Commands

| Command                                       | What it does                                                              |
| --------------------------------------------- | ------------------------------------------------------------------------- |
| `npm run dev`                                 | Start the API and web app in watch mode                                   |
| `npm run build`                               | Production build                                                          |
| `npm run lint` / `typecheck` / `format:check` | Static checks                                                             |
| `npm run test:unit`                           | Unit tests, no services needed                                            |
| `npm run test:web`                            | Web component tests                                                       |
| `npm run test:integration`                    | Integration tests in the separate `liiv_test` database (needs `infra:up`) |
| `npm run test:e2e`                            | Browser tests in installed Chrome (needs `infra:up` and a running app)    |
| `npm run db:migrate`                          | Create and apply a migration during development                           |
| `npm run infra:down`                          | Stop the containers, keeping their data                                   |

## Project structure

```text
apps/api          NestJS API
apps/web          Next.js web app
packages/shared   Zod schemas and types shared by API and clients
packages/config   Base TypeScript configuration
prisma            Schema, migrations, seed
tests/e2e         Playwright browser tests
docs              Architecture, public API, webhooks, integrations, insights, database and security notes
```

## Roadmap

- [x] **1. Foundation:** monorepo, infrastructure, schema, API core, CI
- [x] **2. Accounts:** authentication, OAuth sign-in, web app shell, design system
- [x] **3. Core product:** activities, analytics, demo mode, dashboards
- [x] **4. Integrations:** GitHub, Google Calendar, CSV import, background jobs
- [x] **5. Developer platform:** public API v1, API keys, developer portal
- [x] **6. Insights:** findings, questions and weekly reports, with an optional local model
- [x] **7. Ownership:** export, deletion, privacy controls, webhooks, custom dashboards, notifications
- [ ] **8. Launch:** landing page, end-to-end tests, production images, deployment guide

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

## License

[MIT](LICENSE)
