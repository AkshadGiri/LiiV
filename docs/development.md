# Development

The [README](../README.md#installation) covers installation. This page is about working on the code.

## Daily commands

| Command                                      | What it does                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------------- |
| `npm run dev`                                | API and web app, restarting on changes. Changes in `packages/shared` need a restart |
| `npm run infra:up` / `infra:down`            | Start or stop PostgreSQL, Redis and Mailpit. Stopping keeps their data              |
| `npm run format` / `format:check`            | Prettier                                                                            |
| `npm run lint` / `typecheck`                 | ESLint, and TypeScript in all packages                                              |
| `npm run build`                              | Production build of everything                                                      |
| `npm run db:migrate -- --name what_changed`  | Create and apply a migration after editing `prisma/schema.prisma`                   |
| `npm run db:deploy` / `db:seed`              | Apply existing migrations, and add the reference data                               |
| `npm run db:backup` / `db:restore -- <file>` | Save or restore a database. See [deployment](deployment.md#6-backups)               |

Run Prettier from the repository root, or it does not find its settings.

## Tests

| Command                    | Covers                                                 | Needs                             |
| -------------------------- | ------------------------------------------------------ | --------------------------------- |
| `npm run test:unit`        | Calculations, parsing, encryption, configuration, mail | Nothing                           |
| `npm run test:web`         | Components in jsdom                                    | Nothing                           |
| `npm run test:integration` | The API over HTTP with real PostgreSQL and Redis       | `infra:up`                        |
| `npm run test:e2e`         | Whole journeys in Chrome                               | `infra:up`, a running app, Chrome |
| `npm test`                 | The first three                                        | `infra:up`                        |

Integration tests use the separate database `liiv_test` and stand-ins for Google, GitHub and Ollama. Browser tests create
new accounts and demos in whatever database the running app uses. Set `E2E_BASE_URL` to test another address.

CI runs everything except the browser tests, and also builds and starts the Docker images.

## Where things go

- **A field or rule used by both sides:** a Zod schema in `packages/shared`.
- **An endpoint:** a controller that validates and delegates, a service with the logic, and an integration test. Routes need a
  session unless they are marked `@Public()`.
- **A public endpoint:** also declare its permission with `@Endpoint` and list it in `PUBLIC_ENDPOINTS`. A test compares both.
- **Anything that writes activities:** through `ActivityWriter`, which keeps totals and caches right.
- **A page:** a thin file in `apps/web/app`, with its content in `apps/web/features`. Signed-in pages also go in
  `components/layout/navigation.ts`.
- **A provider:** see [adding a provider](integrations.md#adding-a-provider).

## Conventions

- No `any`. Validate data where it enters.
- `null` means "not recorded" and is never shown as `0`.
- Text in the app is in sentence case, says what happened and what to do next.
- Every new list, chart or form has a loading, an empty and an error state.
- Colours come from the variables in `app/globals.css`, so both themes work.
- Pages must not load scripts from other sites. The content security policy in `apps/web/proxy.ts` blocks them.
- Never log tokens, addresses, titles or anything else a user entered.

## Landing page screenshots

The images in `apps/web/public/previews` show a demo workspace at 1360 × 850 in both themes. Replace all six when the pages
change noticeably, and never use a real account for them. `docs/demo.webp` is the animated tour in the README, also of a demo workspace.
