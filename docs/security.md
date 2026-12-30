# Security

This covers what is implemented today.

## Sign-in

- Passwords are hashed with Argon2id (19 MiB, 2 passes). Unknown emails do the same work, so response
  time does not reveal which accounts exist.
- Sessions use 256-bit random tokens in an `HttpOnly`, `SameSite=Lax` cookie for 30 days. Over HTTPS the
  cookie is also `Secure` with the `__Host-` prefix.
- Emailed links carry their token in the URL fragment, which is never sent to servers or in referrers.
  Links work once. Confirmation links last 24 hours and reset links 1 hour.
- A password reset signs out every device. A password change signs out every other device.

## OAuth

- Every flow uses PKCE and a single-use state that is bound to the browser by a cookie.
- Tokens from signing in are used once to read the profile and are never stored.
- A provider links to an existing account only if that account's email is confirmed. Otherwise someone
  could register your address first and gain access when you later sign in with Google or GitHub.

## Integrations

- Connecting is separate from signing in and asks for its own consent. The callback must come from the same
  user and browser that started it.
- Provider tokens are encrypted with AES-256-GCM. Each value is bound to its user and provider, so it cannot
  be copied to another row. The key is `ENCRYPTION_KEY`, kept outside the database.
- Tokens are never returned by the API or written to logs. Provider responses are not logged either.
- Google Calendar access is read-only, and events marked as private are never stored. GitHub offers no read-only access to private repositories, so LiiV asks
  for the wider `repo` scope only if the user opts in.
- Disconnecting deletes the tokens and asks the provider to revoke them.
- Uploaded files are limited to 2 MB and 10,000 rows, and deleted once processed.

## API keys

- A key has 256 random bits. Only its SHA-256 hash is stored, and the key is shown once.
- Keys can only read, and only the categories chosen when they were created. They cannot manage keys or
  reach the rest of the API, and a session does not open the public API.
- Each key is limited to 120 requests per minute. Revoking or rotating takes effect on the next request.
- Keys keep working after a password change or reset. If an account may be compromised, revoke its keys too.
- The explorer keeps a key in memory only, and code examples never contain it.
- Requests are recorded without query strings or response contents, and deleted after 30 days. Requests
  refused by the rate limit are not recorded, so a runaway program cannot fill the database.

## Insights

- Everything is calculated on the server from the user's own records. Nothing is sent to an AI service.
- A local language model is used only if the server has one and the user switched it on. It gets calculated
  results and the question. Models that Ollama runs in its cloud are refused by name.
- The model has no tools and cannot read or change data. Text from records, such as a book title, could still
  try to influence its wording. Its answer is checked against the results and shown as plain text.
- Failures are logged without the question or the answer.
- Questions stay in the history until the user clears it. They are not deleted automatically.

## Privacy controls

Under **Settings → Privacy**, each user chooses per category:

- **API and webhooks:** API keys cannot read the other categories, whatever their permissions, and no events about
  them are sent. This applies to the next request of existing keys.
- **AI model:** the other categories are left out of what a model receives. A question about one of them is
  answered by the rules. The model still gets the wording of any other question.

These settings do not change what the user sees in LiiV.

## Export and deletion

- An export holds everything stored about the user except secrets: no password or key hashes, provider tokens or
  webhook secrets. It is limited to 10 per hour per IP.
- In CSV files, text that a spreadsheet would run as a formula gets a leading apostrophe.
- Deleting an account needs its email address and, if it has one, its password. All rows are deleted in one
  transaction. Then providers are asked to revoke access. If one does not respond, LiiV's copy of the token is
  still gone, and the user can remove the access at the provider.
- Audit entries stay without a reference to the user. Backups that the operator made are not changed.

## Webhooks

- Users choose the address, so LiiV connects only to public addresses over HTTPS. The address is checked when the
  connection is made, not only when it is saved, so a changed DNS answer does not help an attacker. Redirects are
  not followed and response bodies are not read.
- `WEBHOOKS_ALLOW_LOCAL=true` switches these checks off. Use it only for a LiiV that nobody else can use.
- Messages are signed with a secret per webhook, which is stored encrypted and shown once.
- Demo workspaces cannot add webhooks, because anyone can start one.

## Requests

- State-changing requests must come from `WEB_ORIGIN`.
- Rate limits are stored in Redis per IP, and per account for login and mail. If Redis is down, limited
  routes return 503 instead of running unprotected.
- `TRUST_PROXY_HOPS` must match the number of proxies in front of the API: `1` for the web app alone, `3` on Render.
  If it is too high, or the API can be reached directly, clients can forge their IP address and avoid the per-IP
  limits. See [deployment](deployment.md#trusted-proxies) for a check.
- In production, mail is sent only over encrypted connections.
- Logs contain no headers, bodies, query strings, recipients or links. Audit entries contain no
  personal data.

## Browser protection

- A content security policy allows only LiiV's own scripts, each marked with a value that is new for every page. An injected
  script does not run. Forms, images and requests are limited to LiiV's own address, and other sites cannot embed it.
- Browsers are told to use only HTTPS for a year after the first visit over HTTPS.

## Demo mode

- Each demo is a separate user without a password or a usable email address, limited to 10 per hour per IP.
- An expired demo stops working at once. Its data is deleted within about an hour.

## Clean-up

Every hour, LiiV deletes expired sessions, email tokens and demo workspaces, and API requests, webhook deliveries and
revoked keys older than 30 days, and notifications older than 90 days.

## Known limitations

- Sign-up reports when an email is already registered. This is a usability choice, limited to 10
  attempts per hour per IP.
- Requests with an invalid API key are not limited per IP. Guessing a 256-bit key is not feasible, but such
  requests still cost a database lookup.
- There is no two-factor authentication.
- The content security policy allows inline styles, because charts and menus position themselves with them. Scripts are not
  affected.
- There is no built-in rotation of `ENCRYPTION_KEY`. After a change, users must reconnect their
  accounts and add their webhooks again.
