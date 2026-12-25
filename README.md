# LiiV

**Life Intelligence & Integration Vault**: _Your Entire Life. One Intelligent API._

LiiV is a personal data platform. It will collect coding, fitness, sleep, reading and
productivity records from separate apps, normalize them into one store you own, and expose
them through a single API.

> **Status: phase 1 of 8.** The foundation is in place. There is no user interface,
> sign-in or integration yet. See the [roadmap](#roadmap) for what is built and what is planned.

## What works today

- NestJS API with validated configuration, structured logs, request IDs and one consistent
  response and error format
- Liveness and readiness endpoints that check PostgreSQL and Redis
- Generated OpenAPI document and Swagger UI
- Normalized PostgreSQL schema for users, preferences, audit logs and all activity types
- Unit tests, integration tests against real PostgreSQL and Redis, and a CI workflow

## Architecture

```mermaid
flowchart LR
  Client[HTTP client] --> API[NestJS API]
  API --> PG[(PostgreSQL)]
  API --> Redis[(Redis)]
  Shared["@liiv/shared<br/>Zod contracts"] -.-> API
```

Details and reasoning: [architecture](docs/architecture.md) · [database](docs/database.md)

| Area    | Choice                                      |
| ------- | ------------------------------------------- |
| Runtime | Node.js 24 (22.12 or newer), TypeScript 5.9 |
| API     | NestJS 11, Zod 4                            |
| Data    | PostgreSQL 16, Prisma 6, Redis 7            |
| Tests   | Jest 30, Supertest                          |

## Getting started

You need Node.js 22.12+, npm, and Docker with Compose.

```bash
npm install
npm run setup:env     # creates .env from .env.example, never overwrites
npm run infra:up      # PostgreSQL on 5442, Redis on 6389
npm run db:generate
npm run db:deploy
npm run db:seed
npm run dev
```

- Health: <http://localhost:4000/api/health/ready>
- API docs: <http://localhost:4000/api/docs>

### Environment variables

| Variable                    | Purpose                                                  |
| --------------------------- | -------------------------------------------------------- |
| `DATABASE_URL`, `REDIS_URL` | Connection strings (required)                            |
| `WEB_ORIGIN`                | The one browser origin allowed by CORS (required)        |
| `API_PORT`                  | API port, default `4000`                                 |
| `TRUST_PROXY_HOPS`          | Trusted reverse proxies in front of the API, default `0` |
| `LOG_LEVEL`                 | Pino log level, default `info`                           |

## Commands

| Command                                       | What it does                                                              |
| --------------------------------------------- | ------------------------------------------------------------------------- |
| `npm run dev`                                 | Start the API in watch mode                                               |
| `npm run build`                               | Production build                                                          |
| `npm run lint` / `typecheck` / `format:check` | Static checks                                                             |
| `npm run test:unit`                           | Unit tests, no services needed                                            |
| `npm run test:integration`                    | Integration tests in the separate `liiv_test` database (needs `infra:up`) |
| `npm run db:migrate`                          | Create and apply a migration during development                           |
| `npm run infra:down`                          | Stop the containers, keeping their data                                   |

## Project structure

```text
apps/api          NestJS API
packages/shared   Zod schemas and types shared by API and clients
packages/config   Base TypeScript configuration
prisma            Schema, migrations, seed
docs              Architecture and database notes
```

## Roadmap

- [x] **1. Foundation:** monorepo, infrastructure, schema, API core, CI
- [ ] **2. Accounts:** authentication, OAuth sign-in, web app shell, design system
- [ ] **3. Core product:** activities, analytics, demo mode, dashboards
- [ ] **4. Integrations:** GitHub, Google Calendar, CSV import, background jobs
- [ ] **5. Developer platform:** public API v1, API keys, developer portal
- [ ] **6. AI insights:** grounded assistant and weekly reports
- [ ] **7. Ownership:** export, deletion, privacy controls, webhooks, custom dashboards
- [ ] **8. Launch:** landing page, end-to-end tests, production images, deployment guide

## Troubleshooting

- **`Invalid environment configuration`**: run `npm run setup:env`, then compare `.env` with `.env.example`.
- **Readiness returns 503**: the message names the unavailable service. Run `npm run infra:up`.
- **`database "liiv_test" does not exist`**: the test database is created with the volume. Create it with
  `docker compose exec postgres createdb -U liiv liiv_test`.

## License

[MIT](LICENSE)
