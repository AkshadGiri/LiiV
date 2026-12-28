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
- Google Calendar access is read-only. GitHub offers no read-only access to private repositories, so LiiV asks
  for the wider `repo` scope only if the user opts in.
- Disconnecting deletes the tokens and asks the provider to revoke them.
- Uploaded files are limited to 2 MB and 10,000 rows, and deleted once processed.

## Requests

- State-changing requests must come from `WEB_ORIGIN`.
- Rate limits are stored in Redis per IP, and per account for login and mail. If Redis is down, limited
  routes return 503 instead of running unprotected.
- With `TRUST_PROXY_HOPS=1` the API must be reachable only through the web app. Otherwise clients can
  forge their IP address and avoid the per-IP limits.
- Logs contain no headers, bodies, query strings, recipients or links. Audit entries contain no
  personal data.

## Demo mode

- Each demo is a separate user without a password or a usable email address, limited to 10 per hour per IP.
- An expired demo stops working at once. Its data is deleted within about an hour.

## Clean-up

Every hour, LiiV deletes expired sessions, email tokens and demo workspaces.

## Known limitations

- Sign-up reports when an email is already registered. This is a usability choice, limited to 10
  attempts per hour per IP.
- There is no two-factor authentication.
- The web app does not send a Content-Security-Policy yet.
- There is no built-in rotation of `ENCRYPTION_KEY`. After a change, users must reconnect their accounts.
