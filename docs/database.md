# Database

```mermaid
erDiagram
  User ||--o| UserProfile : has
  User ||--o| UserPreference : has
  User ||--o{ Session : "signed in with"
  User ||--o{ OAuthAccount : links
  User ||--o{ EmailToken : receives
  User ||--o{ Activity : owns
  User ||--o{ DailyMetric : "summarized in"
  User ||--o{ Book : owns
  User |o--o{ AuditLog : "referenced by"
  ActivitySource ||--o{ Activity : provides
  Activity ||--o| CodingActivity : detail
  Activity ||--o| FitnessActivity : detail
  Activity ||--o| SleepRecord : detail
  Activity ||--o| ReadingSession : detail
  Activity ||--o| FocusSession : detail
  Activity ||--o| ProductivityRecord : detail
  User ||--o{ Integration : connects
  Integration ||--o{ SyncRun : "synced by"
  User ||--o{ Import : uploads
  Import |o--o{ Activity : added
  User ||--o{ ApiKey : creates
  ApiKey ||--o{ ApiRequest : made
  User ||--o{ InsightAnswer : asked
  User ||--o{ InsightReport : "summarized by"
  User ||--o{ Dashboard : arranges
  User ||--o{ Webhook : adds
  Webhook ||--o{ WebhookDelivery : sends
  User ||--o{ Notification : receives
  Book |o--o{ ReadingSession : "read in"
```

## Activity and its details

Every record is an `Activity` row holding the shared fields, plus one row in a type-specific detail
table. The timeline and daily totals can then query one indexed table, while details stay typed
columns instead of JSON.

## Daily metrics

`daily_metrics` is derived data, keyed by user, category and local day. It can always be rebuilt from
`activities`, and nothing else may write to it.

## Integrations and imports

- `integrations` holds one connection per user and provider. `credentials` is encrypted by the API.
- `sync_runs` records every sync. The unique `active_key` is set while a run is unfinished, so the
  database allows only one at a time per integration. Runs older than 90 days are deleted.
- `imports` holds the uploaded file only until it is processed. Activities keep the ID of the import that
  added them, which makes an import reversible.

## API keys and requests

- `api_keys` holds the SHA-256 hash of each key, its first characters to recognize it by, and its
  permissions. A revoked key keeps its row for 30 days, so recent requests still show its name.
- `api_requests` holds one row per public API request: path without the query, status, duration and request
  ID. Rows are deleted after 30 days.

## Insights

- `insight_answers` holds each question with its answer, until the user clears the history.
- `insight_reports` holds one weekly report per user and week. Both keep their result as JSON that is
  validated when read, because it is a snapshot and never queried by its contents.

## Dashboards, webhooks and notifications

- `dashboards.widgets` is JSON that is validated when written and read. It holds choices, never results.
- `webhooks.secret` is encrypted, not hashed, because LiiV needs it to sign messages. `failures` counts
  deliveries in a row that were given up.
- `webhook_deliveries` is the record of every message. Rows are deleted after 30 days.
- `notifications.key` is unique per user, for messages that must appear only once. Rows are deleted after 90 days.
- `user_preferences.api_categories` and `ai_categories` hold the privacy settings.

## Rules

- **Ownership:** every user-owned row has a `user_id`, or reaches one through its activity. Deleting a
  user cascades to all of it. Audit logs remain with `user_id` cleared, so their metadata must never
  contain personal data.
- **Secrets:** passwords are Argon2id hashes. Session tokens, email tokens and API keys are stored only as SHA-256 hashes.
- **Idempotency:** `(user_id, source_id, external_id)` is unique, so importing the same record twice
  cannot duplicate it. Manual entries have a null `external_id` and are exempt.
- **Time:** columns are `timestamptz`. A record belongs to the local day of `occurred_at` in the user's
  timezone. For sleep, `occurred_at` is the wake time.
- **Simulated data:** records from the `demo` source are flagged through `activity_sources.is_simulated`.
  A check constraint requires every demo user, and no other, to have an expiry time.
- **Checks:** the database rejects unnormalized emails, negative quantities, records that end before
  they start, and sleep quality outside 1 to 5. Prisma cannot express these, so they are written by
  hand in the initial migration.

## Migrations

Change `prisma/schema.prisma`, then run `npm run db:migrate -- --name describe_change`. Deployments
run `npm run db:deploy`. Never edit a migration that has been applied elsewhere.
