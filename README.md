# LiiV

**Life Intelligence & Integration Vault**: _Your Entire Life. One Intelligent API._

LiiV is a personal data platform. It will collect coding, fitness, sleep, reading and
productivity records from separate apps, normalize them into one store you own, and expose
them through a single API.

> **Status: phase 3 of 8.** You can record activity by hand and explore it in dashboards, or open a
> demo with simulated data. Integrations and the public data API are not built yet. See the [roadmap](#roadmap).

## What works today

- Dashboards for coding, fitness, sleep, reading and productivity: totals compared with the previous
  period, trends, breakdowns and streaks, for up to 366 days
- Activity timeline with search, filters, sorting and pagination
- Manual entries for workouts, sleep, reading, tasks, focus and learning. They can be deleted, but not
  edited yet. Coding records and meetings need an integration, which arrives in phase 4
- Demo mode: a private workspace with clearly labelled simulated data that expires after 24 hours
- Sign-up, login, email confirmation and password reset
- Google and GitHub sign-in (each needs its own OAuth credentials)
- Profile, timezone, theme, password and active-session management
- Responsive web app with dark and light themes
- NestJS API with validated configuration, structured logs, request IDs and one consistent
  response and error format
- Liveness and readiness endpoints that check PostgreSQL and Redis
- Generated OpenAPI document and Swagger UI
- Normalized PostgreSQL schema for accounts, sessions, audit logs and all activity types
- Unit, component, integration (real PostgreSQL and Redis) and browser tests, and a CI workflow

## Architecture

```mermaid
flowchart LR
  Browser --> Web[Next.js web app]
  Web -- "/api proxy" --> API[NestJS API]
  API --> PG[(PostgreSQL)]
  API --> Redis[(Redis)]
  API --> SMTP[SMTP server]
  API --> OAuth[Google / GitHub OAuth]
  Shared["@liiv/shared<br/>Zod contracts"] -.-> API
  Shared -.-> Web
```

Details and reasoning: [architecture](docs/architecture.md) · [database](docs/database.md) · [security](docs/security.md)

| Area    | Choice                                                                                    |
| ------- | ----------------------------------------------------------------------------------------- |
| Runtime | Node.js 24 (22.12 or newer), TypeScript 5.9                                               |
| API     | NestJS 11, Zod 4                                                                          |
| Web     | Next.js 16, React 19, Tailwind CSS 4, Radix UI, TanStack Query, React Hook Form, Recharts |
| Data    | PostgreSQL 16, Prisma 6, Redis 7                                                          |
| Tests   | Jest 30, Supertest, Vitest 4, Playwright                                                  |

## Getting started

You need Node.js 22.12+, npm, and Docker with Compose.

```bash
npm install
npm run setup:env     # creates .env from .env.example, never overwrites
npm run infra:up      # PostgreSQL 5442, Redis 6389, Mailpit 1035/8035
npm run db:generate
npm run db:deploy
npm run db:seed
npm run dev
```

- Web app: <http://localhost:3000>
- Outgoing mail (Mailpit): <http://localhost:8035>
- Health: <http://localhost:4000/api/health/ready>
- API docs: <http://localhost:4000/api/docs>

### Environment variables

| Variable                                   | Purpose                                                                  |
| ------------------------------------------ | ------------------------------------------------------------------------ |
| `DATABASE_URL`, `REDIS_URL`                | Connection strings (required)                                            |
| `WEB_ORIGIN`                               | The one browser origin allowed by CORS (required)                        |
| `API_PORT`                                 | API port, default `4000`                                                 |
| `TRUST_PROXY_HOPS`                         | Trusted proxies in front of the API: `1` behind the web app, default `0` |
| `LOG_LEVEL`                                | Pino log level, default `info`                                           |
| `SMTP_URL`, `MAIL_FROM`                    | Outgoing mail. Without `SMTP_URL`, no mail is sent                       |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Enable Google sign-in                                                    |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Enable GitHub sign-in                                                    |
| `API_INTERNAL_URL`                         | Where the web server reaches the API. Read at build time for the proxy   |

### Google and GitHub sign-in

The buttons appear once credentials are set and the API is restarted.

1. **Google:** create an OAuth client of type "Web application" in the
   [Google Cloud console](https://console.cloud.google.com/apis/credentials) with the redirect URI
   `http://localhost:3000/api/auth/oauth/google/callback`.
2. **GitHub:** create an [OAuth app](https://github.com/settings/developers) with the callback URL
   `http://localhost:3000/api/auth/oauth/github/callback`.
3. Put the client IDs and secrets in `.env`.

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
docs              Architecture, database and security notes
```

## Roadmap

- [x] **1. Foundation:** monorepo, infrastructure, schema, API core, CI
- [x] **2. Accounts:** authentication, OAuth sign-in, web app shell, design system
- [x] **3. Core product:** activities, analytics, demo mode, dashboards
- [ ] **4. Integrations:** GitHub, Google Calendar, CSV import, background jobs
- [ ] **5. Developer platform:** public API v1, API keys, developer portal
- [ ] **6. AI insights:** grounded assistant and weekly reports
- [ ] **7. Ownership:** export, deletion, privacy controls, webhooks, custom dashboards
- [ ] **8. Launch:** landing page, end-to-end tests, production images, deployment guide

## Troubleshooting

- **`Invalid environment configuration`**: run `npm run setup:env`, then compare `.env` with `.env.example`.
- **Readiness returns 503**: the message names the unavailable service. Run `npm run infra:up`.
- **Port 3000 is taken**: set `WEB_ORIGIN=http://localhost:3100` in `.env`, then run `npm run dev -w @liiv/api` and, in
  a second terminal, `npm run dev -w @liiv/web -- -p 3100`. The API rejects requests from any other origin.
- **`database "liiv_test" does not exist`**: the test database is created with the volume. Create it with
  `docker compose exec postgres createdb -U liiv liiv_test`.

## License

[MIT](LICENSE)
