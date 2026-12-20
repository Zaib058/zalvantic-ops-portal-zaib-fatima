# Security checklist

I checked the portal against the **OWASP Top 10:2025**. For each risk this says
what I did, where it is in the code, and what is still open.

Legend: ✅ done and tested, 🟡 partly done, ⬜ not done yet.

| #   | Risk                                   | Status |
| --- | -------------------------------------- | ------ |
| A01 | Broken Access Control                  | ✅     |
| A02 | Security Misconfiguration              | ✅     |
| A03 | Software Supply Chain Failures         | 🟡     |
| A04 | Cryptographic Failures                 | ✅     |
| A05 | Injection                              | ✅     |
| A06 | Insecure Design                        | ✅     |
| A07 | Authentication Failures                | 🟡     |
| A08 | Software or Data Integrity Failures    | 🟡     |
| A09 | Security Logging and Alerting Failures | 🟡     |
| A10 | Mishandling of Exceptional Conditions  | ✅     |

## A01 Broken Access Control ✅

- Every route except login, register, the health check and the public
  certificate check goes through `requireAuth`, and the admin and reviewer routes
  also through `requireRole`. The server decides, the page only hides buttons.
- An intern only sees their own data (`/api/my-tasks`, `/api/reviews/timeline`,
  `/api/certificates/mine`). A reviewer only sees the submissions of their own
  domain, checked with a query on every request.
- Tests: `interns.test.ts`, `cohorts.test.ts`, `tasks.test.ts`, `reviews.test.ts`
  (intern 403, other domain 403, no token 401), `certificates.test.ts`,
  `auditApi.test.ts` (only an admin reads the audit log).
- The certificate check (`GET /api/verify/:code`) is public **on purpose**. It
  sends only the holder, the domain and the date.

## A02 Security Misconfiguration ✅

- `helmet` with a strict policy for a json-only api: `default-src 'none'`,
  `frame-ancestors 'none'`, `no-referrer`, and no `X-Powered-By` header.
- CORS only allows `CLIENT_URL`. Before week 7 it allowed every website.
- Every answer under `/api` has `Cache-Control: no-store`.
- Request bodies are limited to 100 kb.
- Secrets live in `.env`, which is in `.gitignore`. `.env.example` has empty values.
- Test: `security.test.ts`.
- Open: HTTPS comes from the hosting in week 8. Behind a proxy `TRUST_PROXY=1`
  must be set, or every visitor would share one rate limit.

## A03 Software Supply Chain Failures 🟡

- `package-lock.json` is committed, so everybody installs the same versions.
- I pinned `pdfkit` to 0.20 because 0.21 needs an ESM-only dependency that Jest
  can't load.
- Result of `npm audit` on the server: `<paste the summary here>`
- Result of `npm audit` on the client: `<paste the summary here>`
- Open: no automatic dependency updates or scanning yet. The CI in week 8 can run
  `npm audit`.

## A04 Cryptographic Failures ✅

- Passwords are hashed with bcrypt. Only the hash is stored, and it is never sent.
- The JWT secret comes from the environment. Access tokens expire.
- Certificate codes are made with `crypto.randomBytes(24)` (32 characters), so they
  can't be guessed, and they are never a counter.
- The audit log leaves out any key that sounds like a secret.
- Open: the connection is only encrypted when the site is served over HTTPS (week 8).

## A05 Injection ✅

- Every body and query is checked with Zod before it is used, and Mongoose casts
  the types, so a value like `{"$ne": ""}` is not accepted as text.
- The audit filter is escaped before it is used in a pattern (test: `.*` finds nothing).
- The CSV import checks every row. Mails escape names and titles, so they can't
  hold html (test: `mail.test.ts`).
- React escapes everything it shows. There is no `dangerouslySetInnerHTML`.

## A06 Insecure Design ✅

- The rules are on the server and use the server's clock: release time, deadline,
  late days, one submission per intern and task.
- Database indexes enforce the rules: one review per submission, one certificate
  per intern, one task per cohort, domain and week.
- A certificate needs 8 approved tasks, and a review that asks for changes does
  not count. The simulated 8 week run (`simulation.test.ts`) proves the whole flow.
- Rate limits protect login (10 tries in 15 minutes), the public check (30 a minute)
  and the whole api (600 in 15 minutes). Test: `rateLimit.test.ts`.

## A07 Authentication Failures 🟡

- bcrypt, rate limit on login and register, the same message for a wrong email and
  a wrong password, and every failed login is written in the audit log.
- Open: no lockout for one account after many failures, no password reset, and
  no second factor.

## A08 Software or Data Integrity Failures 🟡

- The lock file and the unique indexes (see A03 and A06). The audit log is only
  ever added to: there is no route that changes or deletes an entry.
- Open: the CI in week 8 will run the tests before anything is merged. The audit
  log is in the same database, so someone with database access could change it.

## A09 Security Logging and Alerting Failures 🟡

- The audit log records logins, failed logins, registrations, every change to
  interns, cohorts and tasks, imports, reviews, certificates, and what the scheduler
  does. An admin reads it in the portal. Tests: `audit.test.ts`,
  `auditActions.test.ts`, `auditApi.test.ts`.
- Open: nothing warns anybody when something looks wrong (for example many failed
  logins). That would need alerts.

## A10 Mishandling of Exceptional Conditions ✅

- One error handler answers with a short, safe message and writes the real error
  only in the server console. A bad json body gets 400, a body that is too big 413,
  an address that does not exist gets a json 404.
- Writing the audit log, sending mail and making a certificate can't fail the
  request that started them. The scheduler catches its errors and runs again at the
  next hour.
- Tests: `security.test.ts`, `audit.test.ts`.

## How to run the checks

`cd server && npm test` runs all the tests (about 200).
`npm audit` shows known problems in the packages.
