# Architecture

This describes what exists now. Planned work is in the README roadmap.

## Request path

The browser only talks to the web app, which proxies `/api` to the API. Cookies therefore stay
first-party. Server components call the API directly and forward the session cookie.

1. `nestjs-pino` assigns a request ID. A caller's `x-request-id` is kept only if it matches
   `[A-Za-z0-9_-]{8,64}`, so callers cannot inject text into logs.
2. Helmet and CORS headers are applied. Only `WEB_ORIGIN` is allowed.
3. Three global guards run in order: origin check, rate limit, session. A route needs a session unless
   it is marked `@Public()`, so a forgotten annotation fails closed.
4. `ZodValidationPipe` validates input against DTOs built from Zod schemas. The same schemas
   generate the OpenAPI document.
5. Controllers handle HTTP only and delegate to services.
6. `ResponseInterceptor` returns `{ data, meta: { requestId } }`.
7. `ApiExceptionFilter` returns `{ error: { code, message, requestId, details? } }`.
   Unexpected errors are logged with their stack and returned as a generic 500.

## Decisions

**Modular monolith.** One deployable API keeps transactions and refactoring simple. Module
boundaries leave room to split later.

**Shared contracts.** `@liiv/shared` holds the Zod schemas used by both sides, so the web app and
the API cannot drift apart silently.

**Fail fast on configuration, not on dependencies.** Invalid environment variables stop the
process. An unreachable database does not: liveness stays green and readiness returns 503, so an
orchestrator stops routing traffic without restarting a healthy process.

**Logs use an allow-list.** Only the request ID, method, path and status are logged. Headers, bodies
and query strings never are.

**Pinned major versions.** Prisma 6, NestJS 11 and TypeScript 5.9 are used rather than the newest
majors, because the NestJS, Zod and OpenAPI packages support this combination together.

**Server sessions instead of JWTs.** Sessions are database rows, so logout, password changes and
"sign out this device" take effect immediately. The cost is one indexed lookup per request.

**Analytics read a rollup.** `daily_metrics` holds one row per user, category and local day. It is
rebuilt for the affected days in the same transaction as each write, under a per-user lock, so
dashboards never disagree with the records. Changing the timezone rebuilds all of a user's days.

**Cached results are versioned.** Analytics responses are cached in Redis under a per-user version.
A write replaces the version after it commits, so old results are never read again.

**Missing is not zero.** A statistic without data is `null` and shows as a dash. Averages, such as
sleep, count only days with records.

**Demo workspaces are separate users.** Each visitor gets their own temporary account, so simulated
records can never mix with real ones and no demo-specific paths exist in the queries.

**Navigation lists only what exists.** Sections are added to the sidebar when they are built.
