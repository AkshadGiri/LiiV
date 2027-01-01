# Integrations

Setup steps are in the [README](../README.md#google-and-github).

| Source          | Reads                                                          | Access requested                        |
| --------------- | -------------------------------------------------------------- | --------------------------------------- |
| GitHub          | Commits, pull requests and issues you wrote                    | `read:user`, plus `repo` if you opt in  |
| GitLab          | Commits, merge requests (`PULL_REQUEST`) and issues you wrote  | `read_api` (read-only)                  |
| Google Calendar | Finished meetings with at least two people, and focus time     | `openid email calendar.events.readonly` |
| CSV             | Workouts, sleep, reading                                       | None                                    |
| Health Connect  | Planned. Android shares it only with an app on the same device | -                                       |

## How a sync works

1. The first sync goes back one year. Later ones continue from the previous sync, with an overlap for
   records that arrive late.
2. Records are stored page by page and matched by external ID, so repeating a sync adds nothing twice.
3. The position advances only after a sync succeeds, so a failure never skips records.
4. The next sync is planned six hours later. "Sync now" starts one at once, unless one is running.

| Problem                         | What happens                                                  |
| ------------------------------- | ------------------------------------------------------------- |
| Outage or network error         | Up to five tries with growing delays, then the run fails      |
| Rate limit                      | The sync waits until the provider allows it again             |
| Expired access token            | It is refreshed automatically                                 |
| Access withdrawn or key changed | The integration asks to be reconnected. Imported records stay |
| Disconnected during a sync      | The sync stops and stores nothing more                        |

Each card shows how many syncs of the last 30 days worked. The bell in the top bar tells you when a sync starts to
fail, when an account must be reconnected and when an import has finished.

Disconnecting keeps the imported records unless you choose to delete them.

### Limits

- Automated tests use stand-in servers. With live accounts, a GitHub import and a Google Calendar connection
  have been checked by hand, but not yet the import of a real calendar event.
- GitHub: commits on the default branch of repositories you own, collaborate on or reach through an
  organization. Organizations can block access.
- Google Calendar: the primary calendar only. Events marked as private are skipped. Changes to events older than 30 days are not noticed.
- While a Google app is in testing mode, Google ends its access after seven days and users must reconnect.

## CSV files

UTF-8, up to 2 MB and 10,000 rows, separated by commas, semicolons or tabs. The first row names the columns.

| Kind     | Required                            | Optional                                                |
| -------- | ----------------------------------- | ------------------------------------------------------- |
| Workouts | `start`, `type`, `duration_minutes` | `distance_km`, `calories`                               |
| Sleep    | `start`, `end`                      | `quality` (1 to 5)                                      |
| Reading  | `start`, `book`, `pages`            | `author`, `duration_minutes`, `total_pages`, `finished` |

Times look like `2026-01-05 07:30` and use your timezone, unless they carry an offset such as
`2026-01-05T07:30:00Z`. Rows with errors are skipped and listed. Records from an earlier import are
recognized by their content, so uploading a longer version of the same file adds only the new rows.

## Adding a provider

1. Implement `IntegrationAdapter` in `apps/api/src/modules/integrations`: `authorization` (consent parameters),
   `authenticate`, `refresh` if tokens expire, `fetchData`, which yields normalized records, and `disconnect`.
2. Register it in `integrations.module.ts`, and add its ID to `integrationIdSchema`, the `IntegrationProvider` enum and
   the seed.
3. Add its name and icon to `apps/web/features/integrations/providers.ts`.
