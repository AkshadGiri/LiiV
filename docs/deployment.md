# Deployment

Three ways to run LiiV for real. The first one is what <https://liiv.onrender.com> uses.

| Way                                         | Cost                      | Status                                       |
| ------------------------------------------- | ------------------------- | -------------------------------------------- |
| [Render and Neon](#render-and-neon)         | Free, without an end date | In use                                       |
| [Docker on your own machine](#docker)       | Your machine              | Built and tested, also in CI                 |
| [Amazon Web Services](#amazon-web-services) | Paid                      | A design only. Nobody has deployed it so far |

## Render and Neon

One free Render web service runs both the web app and the API. A free Render Key Value instance is the Redis, and
a free Neon project is the PostgreSQL. All three should be in the same region.

### 1. Database

Create a Neon project with PostgreSQL 16. Copy the **direct** connection string, not the pooled one (its host contains
`-pooler`), because migrations need a direct connection. Append
`?sslmode=require&connection_limit=5&connect_timeout=15`.

### 2. Redis

Create a free Key Value instance with the eviction policy **noeviction**. Background jobs would be lost otherwise. Use
its internal URL.

### 3. Web service

Create a free web service for the repository with the Node runtime and the health check path `/api/health/live`.

Build command:

```bash
npm ci --include=dev && npx prisma generate && npm run build && npx prisma migrate deploy && npx prisma db seed
```

Start command. It stops both programs if one of them ends, so that Render starts them again:

```bash
bash -c 'trap "kill 0" TERM; export NODE_OPTIONS=--max-old-space-size=192; (cd apps/api && exec node dist/main.js) & (cd apps/web && exec node ../../node_modules/next/dist/bin/next start -p $PORT) & wait -n; exit 1'
```

Environment:

| Variable                                         | Value                                                                               |
| ------------------------------------------------ | ----------------------------------------------------------------------------------- |
| `NODE_VERSION`, `NODE_ENV`                       | `24`, `production`                                                                  |
| `NEXT_TELEMETRY_DISABLED`                        | `1`                                                                                 |
| `PORT`, `API_PORT`                               | `10000`, `4000`                                                                     |
| `API_INTERNAL_URL`                               | `http://127.0.0.1:4000`. It is read during the build                                |
| `WEB_ORIGIN`                                     | The public address, such as `https://liiv.onrender.com`, without a slash at the end |
| `TRUST_PROXY_HOPS`                               | `3`. See [below](#trusted-proxies)                                                  |
| `RUN_WORKERS`, `WEBHOOKS_ALLOW_LOCAL`            | `true`, `false`                                                                     |
| `DATABASE_URL`, `REDIS_URL`                      | From steps 1 and 2                                                                  |
| `ENCRYPTION_KEY`                                 | `openssl rand -base64 32`. Keep a copy: without it, stored connections are useless  |
| `GOOGLE_CLIENT_ID`, `..._SECRET`, and for GitHub | Optional. Register the callback URLs from the README with the public address        |
| `CONTACT_EMAIL`                                  | Optional. Shown on the privacy and terms pages                                      |
| `SMTP_URL`, `MAIL_FROM`                          | Optional. See the next step                                                         |

### 4. Email

Without email LiiV works, but nobody can reset a password or confirm an address. Render's free services cannot use the
usual mail ports 25, 465 and 587. [Brevo](https://www.brevo.com) also listens on 2525 and has a free plan with 300 emails
per day.

1. Create a Brevo account and verify the address you want to send from.
2. Under **SMTP & API**, create an SMTP key.
3. Set `SMTP_URL=smtp://LOGIN:KEY@smtp-relay.brevo.com:2525` and `MAIL_FROM=LiiV <your verified address>`. In the login,
   write `@` as `%40`.

In production, LiiV refuses to send over a connection that is not encrypted.

### 5. Waking up

A free Render service stops after 15 minutes without visitors, and the next visit takes about a minute. Background jobs
do not run meanwhile. `.github/workflows/wake.yml` calls the site four times a day. Overdue syncs, clean-up and weekly
reports then run at once. In a copy of the repository, change the address and the repository name in that file.

GitHub switches scheduled workflows off after 60 days without activity in the repository, and sends an email about it.
Switch it on again under **Actions**, or let a service such as [cron-job.org](https://cron-job.org) call
`/api/health/ready`. Do not call it more often than needed: a site that never sleeps uses up Neon's free compute hours.

### 6. Backups

Neon's free plan can go back six hours and makes no scheduled backups. Save your own from a computer with Docker:

1. Put the Neon connection string in `.env` as `BACKUP_DATABASE_URL`.
2. Run `npm run db:backup`. It writes a file to `backups/`, which Git ignores.

The file holds personal data and is not encrypted, so keep it somewhere private, and delete old ones. Accounts that were
deleted later are still in it. To restore, create an empty database and run:

```bash
RESTORE_DATABASE_URL="postgresql://..." npm run db:restore -- backups/liiv-2026-01-01T12-00-00.dump
```

In PowerShell, set the variable first with `$env:RESTORE_DATABASE_URL = "postgresql://..."`. The restore does nothing if
the database already has LiiV's tables. Afterwards, point `DATABASE_URL` at the new database and keep the same
`ENCRYPTION_KEY`.

### Free limits

At the end of 2026: 750 hours per month for all free Render services of a workspace together, 512 MB of memory (LiiV uses
about 220 MB), 1 GB of storage and 100 compute hours at Neon. The Key Value instance does not store its data. Losing it is
harmless: limits and caches start again, and lost jobs are planned again from the database.

## Docker

`docker-compose.prod.yml` runs everything: PostgreSQL, Redis, migrations, the API and the web app. Its data is separate
from the development containers.

Create `.env.production`, which Git ignores:

```ini
POSTGRES_PASSWORD=   # openssl rand -hex 24
ENCRYPTION_KEY=      # openssl rand -base64 32
WEB_ORIGIN=http://localhost:3000
```

Remove the comments and fill in the values, then:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build --wait
```

The same command updates LiiV after `git pull`. `WEB_PORT`, `CONTACT_EMAIL`, `SMTP_URL`, `MAIL_FROM`, `TRUST_PROXY_HOPS`
and the Google, GitHub and Ollama settings can go in the same file.

Only your own computer can open it. To let others in, put a proxy with HTTPS in front, such as Caddy, set `WEB_ORIGIN` to the
public `https` address and `TRUST_PROXY_HOPS=2`.

The images can also be built alone. Both use the repository root as their context:

```bash
docker build -f apps/api/Dockerfile -t liiv-api .
docker build -f apps/web/Dockerfile --build-arg API_INTERNAL_URL=http://api:4000 -t liiv-web .
```

## Trusted proxies

LiiV limits requests per IP address. Behind proxies it learns the address from `X-Forwarded-For`, which visitors can forge.
`TRUST_PROXY_HOPS` says how many proxies at the end of that list are yours. The web app counts as one.

If the number is too high, visitors can avoid the limits. If it is too low, all visitors share one limit. Render needs `3`.
Check any other host after deploying: this must end with `429`, not `401`.

```bash
for i in $(seq 1 25); do
  curl -s -o /dev/null -w "%{http_code}\n" -X POST https://YOUR-ADDRESS/api/auth/login \
    -H "Origin: https://YOUR-ADDRESS" -H "Content-Type: application/json" \
    -H "X-Forwarded-For: 203.0.113.$i" -d '{"email":"nobody@example.com","password":"wrong"}'
done
```

## Amazon Web Services

A design for more visitors than the free services can handle. It is not in use and its steps are untested. It costs money
every month, mostly for the database, the load balancer and the running containers.

```mermaid
flowchart LR
  Browser --> DNS[Route 53] --> ALB[Load balancer with HTTPS]
  ALB --> Web[Web containers]
  Web --> API[API containers]
  API --> RDS[(RDS PostgreSQL)]
  API --> Cache[(ElastiCache)]
  Worker[Worker container] --> RDS
  Worker --> Cache
  Secrets[Secrets Manager] -.-> API
  Secrets -.-> Worker
```

| Part             | Service and settings                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------- |
| Images           | ECR, with the two Dockerfiles from this repository                                                          |
| Frontend         | ECS Fargate service for `liiv-web`, at least two tasks. It renders pages on the server, so S3 is not enough |
| Backend          | ECS Fargate service for `liiv-api` with `RUN_WORKERS=false`, reachable only from the web tasks              |
| Background jobs  | A second service from the same image with `RUN_WORKERS=true`                                                |
| Internal address | ECS Service Connect. Build `liiv-web` with that address as `API_INTERNAL_URL`                               |
| PostgreSQL       | RDS for PostgreSQL 16 in private subnets, encrypted, Multi-AZ, automatic backups                            |
| Redis            | ElastiCache in private subnets with `maxmemory-policy` set to `noeviction` and a `rediss://` address        |
| Secrets          | Secrets Manager, passed to the tasks as environment variables                                               |
| HTTPS and domain | Route 53 and a free ACM certificate on the load balancer. Redirect HTTP to HTTPS                            |
| Health checks    | `/icon.svg` for the web app, `/api/health/live` for the API                                                 |
| Migrations       | A one-off task with the API image: `npx prisma migrate deploy && node prisma/seed.ts`, before each update   |
| Logs             | CloudWatch. LiiV writes JSON lines without personal data                                                    |

Set `WEB_ORIGIN` to the domain and `TRUST_PROXY_HOPS=2` (load balancer and web app), then run the check above.
