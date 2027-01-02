# Webhooks

A webhook tells your own program that something happened in LiiV, so it does not have to keep asking. Add one
under **Developer API → Webhooks**. An account can have five. The server needs an `ENCRYPTION_KEY`.

## Events

| Event              | Sent when                                      | `data`                                               |
| ------------------ | ---------------------------------------------- | ---------------------------------------------------- |
| `activity.created` | You add an entry by hand                       | `activityId`, `activityType`, `category`             |
| `import.completed` | A CSV import finishes                          | `importId`, `kind`, `imported`, `invalid`            |
| `sync.completed`   | A sync finishes                                | `provider`, `runId`, `created`, `updated`, `deleted` |
| `sync.failed`      | A sync fails for good                          | `provider`, `runId`                                  |
| `report.created`   | A weekly report is written, also on your click | `reportId`, `weekStart`                              |
| `ping`             | You press **Send a test**                      | `message`                                            |

Records that arrive through a sync or an import do not send `activity.created`.

Messages hold IDs and counts, never titles or other personal content. Read the details through the
[public API](api.md). Events about a category that your [privacy settings](security.md#privacy-controls) hide
from programs are not sent.

## Request

LiiV sends a `POST` request with a JSON body:

```json
{
  "id": "0b6f5c1e-…",
  "type": "sync.completed",
  "createdAt": "2026-03-01T10:00:00.000Z",
  "data": { "provider": "github", "runId": "…", "created": 4, "updated": 0, "deleted": 0 }
}
```

Answer with any 2xx status within 10 seconds. Do slow work after answering. The same `id` can arrive more than
once, for example if your answer got lost, so ignore IDs you have already handled. Events can arrive in a
different order.

## Check the signature

Anyone who knows your address can send requests to it. The `liiv-signature` header proves that a message comes
from LiiV:

```text
liiv-signature: t=1772359200,v1=5257a869…
```

`v1` is the HMAC-SHA256 of `<t>.<body>` in hex, with the signing secret as the key. Use the body exactly as it
arrived, before parsing it. Refuse old timestamps, so that nobody can send a recorded message again.

```js
import { createHmac, timingSafeEqual } from 'node:crypto';

export function isFromLiiv(header, body, secret) {
  const match = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header ?? '');
  if (!match) return false;
  const [, timestamp, signature] = match;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest();
  return timingSafeEqual(Buffer.from(signature, 'hex'), expected);
}
```

The secret is shown once. If you lose it, delete the webhook and add it again.

## Failures

Any other status, a redirect or no answer counts as a failure. LiiV tries again after about 1 minute, 5 minutes,
25 minutes and 2 hours, then gives up on that message. After 10 messages in a row were given up, it switches the
webhook off and notifies you. **Show deliveries** lists the latest 20 with the reason of a failure. On a failed
delivery, **Send again** creates a new delivery with the same event and `data`, keeps the failed row in the log,
and gives the repeated message a new `id`. Messages whose category your privacy settings now hide are not sent
again. Deliveries are kept for 30 days.

## Try it on your own computer

LiiV sends only to public `https` addresses, so that nobody can use it to reach the private network of the
server. If you run LiiV for yourself, set `WEBHOOKS_ALLOW_LOCAL=true` and restart the API. Then addresses such as
`http://localhost:8080/hook` work. Never do this on a server that other people can use.
