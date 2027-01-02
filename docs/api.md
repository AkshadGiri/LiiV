# Public API v1

Read your own LiiV records from scripts, apps and dashboards. The API is read-only.

- **Base URL:** `<your LiiV address>/api/v1`, in development `http://localhost:3000/api/v1`
- **Interactive reference:** `/api/v1/docs`
- **OpenAPI document:** `/api/v1/openapi.json`
- **Portal:** the "Developer API" page has keys, an explorer and usage

## Quick start

Create a key under **Developer API**, store it as `LIIV_API_KEY`, then:

```bash
curl "http://localhost:3000/api/v1/activities/daily" \
  -H "Authorization: Bearer $LIIV_API_KEY"
```

```js
const response = await fetch('http://localhost:3000/api/v1/activities/daily', {
  headers: { Authorization: `Bearer ${process.env.LIIV_API_KEY}` },
});
const { data } = await response.json();
```

```python
import os
import requests

response = requests.get(
    "http://localhost:3000/api/v1/activities/daily",
    headers={"Authorization": f"Bearer {os.environ['LIIV_API_KEY']}"},
    timeout=10,
)
response.raise_for_status()
data = response.json()["data"]
```

## Keys

- A key is shown once, when it is created or rotated. LiiV stores only its hash and cannot show it again.
- A key expires after 30, 90 or 365 days, or never. An account can have 20 keys.
- **Rotating** replaces the secret and keeps the name, permissions and expiry date. The old secret stops
  working at once.
- **Revoking** stops the key at once and cannot be undone.
- Do not put a key in a web page or mobile app, where anyone can read it. Other websites cannot call the
  API from a browser either, because CORS allows only the LiiV web app.

## Permissions

A key can read only what you chose when creating it: `profile:read`, `coding:read`, `fitness:read`,
`sleep:read`, `reading:read` and `productivity:read`.

The `/activities` and `/insights` endpoints need at least one category and return only the categories the key can read.
Asking for another category explicitly returns 403. A record in another category returns 404, as if it did
not exist.

The [privacy settings](security.md#privacy-controls) of the account go first: a category that is hidden from
programs cannot be read by any key, and asking for it returns 403.

## Endpoints

All endpoints use `GET`.

| Path                    | Permission          | Parameters                                  |
| ----------------------- | ------------------- | ------------------------------------------- |
| `/profile`              | `profile:read`      |                                             |
| `/activities`           | any category        | dates, paging, `category`, `type`, `search` |
| `/activities/daily`     | any category        | dates                                       |
| `/activities/weekly`    | any category        | dates                                       |
| `/activities/{id}`      | any category        |                                             |
| `/coding/summary`       | `coding:read`       | dates, `granularity`                        |
| `/coding/commits`       | `coding:read`       | dates, paging                               |
| `/fitness/summary`      | `fitness:read`      | dates, `granularity`                        |
| `/fitness/workouts`     | `fitness:read`      | dates, paging                               |
| `/sleep/summary`        | `sleep:read`        | dates, `granularity`                        |
| `/sleep/history`        | `sleep:read`        | dates, paging                               |
| `/reading/summary`      | `reading:read`      | dates, `granularity`                        |
| `/reading/sessions`     | `reading:read`      | dates, paging                               |
| `/reading/books`        | `reading:read`      | `status`                                    |
| `/productivity/summary` | `productivity:read` | dates, `granularity`                        |
| `/insights`             | any category        | dates                                       |

`/insights` returns [findings](insights.md) and their sources, only from the categories the key can read. A link
between two categories needs both. It never uses a language model.

`/reading/books` returns your books with their reading progress. `status` is optional and can be `PLANNED`,
`READING` or `FINISHED`.

### Dates

`from` and `to` are calendar days such as `2026-03-01`, both included, in the timezone of the account.

- **Lists** accept either one or both. Without dates they cover everything.
- **Summaries and totals** need both or neither, and at most 366 days. Without dates they cover the last 30
  days, or 12 weeks for `/activities/weekly`.
- `granularity` is `day` (default), `week` or `month`. Weeks start on Monday.
- Times in responses are ISO 8601 in UTC.

### Lists

`page` starts at 1, `pageSize` is 25 by default and at most 100, and `sort` is `newest` (default) or
`oldest`. `category` and `type` can be repeated: `?category=CODING&category=SLEEP`.

## Responses

```json
{
  "data": [],
  "meta": { "requestId": "…", "pagination": { "page": 1, "pageSize": 25, "total": 0 } }
}
```

`pagination` is present on lists only. In a summary, `null` means that nothing was recorded, which is
different from `0`. Records with `source.isSimulated` set to `true` are demo data.

## Errors

```json
{
  "error": { "code": "FORBIDDEN", "message": "…", "requestId": "…" }
}
```

| Status | Meaning                                                              |
| ------ | -------------------------------------------------------------------- |
| 422    | A parameter is invalid. `error.details` names it                     |
| 401    | The key is missing, unknown, expired or revoked                      |
| 403    | The key lacks the permission, or the privacy settings forbid it      |
| 404    | The record does not exist, or the key cannot read its category       |
| 429    | Too many requests. Wait for the number of seconds in `retry-after`   |
| 503    | Rate limiting is unavailable, so LiiV refuses the request. Try later |

Every response has an `x-request-id` header. The usage page lists requests by that ID.

## Rate limit

Each key can make 120 requests per minute. Responses to a valid key include `x-ratelimit-limit`,
`x-ratelimit-remaining` and `x-ratelimit-reset` (seconds until the limit resets).

## Usage

The portal shows requests per day and the latest 50 requests. LiiV keeps the path, status, duration and
request ID for 30 days, but never query strings or response contents. Requests refused with 429, or without
a valid key, are not listed.

## Webhooks

To be told when something happens instead of asking repeatedly, see [webhooks](webhooks.md).

## Versioning

New fields and endpoints can appear in v1, so ignore fields you do not know. A change that would break
existing programs gets a new version.
