# Internship Operations Portal

This is the project I'm building during my MERN stack internship at Zalvantic. The idea is a portal that runs a remote internship: cohorts, weekly tasks, reviews and certificates that anyone can verify.

I'm building it one week at a time. So far there is a login system (week 1), roles and intern management (week 2), cohorts with a CSV import (week 3), weekly tasks with submissions (week 4), reviews with feedback (week 5), certificates that anyone can verify (week 6), automation, mail, an audit log and security (week 7), and end-to-end tests, Docker, CI and deployment (week 8).

## Where the project is

| Week | What gets built                 | Finish by  | Status |
| ---- | ------------------------------- | ---------- | ------ |
| 1    | Set up the project and log in   | 08/11/2026 | Done   |
| 2    | Roles and the first real data   | 15/11/2026 | Done   |
| 3    | Cohorts, domains and CSV import | 22/11/2026 | Done   |
| 4    | Weekly tasks and submissions    | 29/11/2026 | Done   |
| 5    | Reviews and feedback            | 07/12/2026 | Done   |
| 6    | Certificates and verification   | 13/12/2026 | Done   |
| 7    | Automation, emails and security | 20/12/2026 | Done   |
| 8    | Tests, Docker and deployment    | 27/12/2026 | Done   |

## What's in week 1

- A server with register, login and one protected route (`/api/auth/me`).
- A client with a login page and a small dashboard that only works when you're logged in.
- Tests for register, login and the token checks.

## What's in week 2

- Every user now has a role: `admin`, `reviewer` or `intern`. New users are always `intern`, and a role sent in the register request is ignored.
- A `requireRole` middleware that blocks users who don't have the right role (403).
- An Intern model and admin-only routes to create, read, update, delete and search interns.
- An interns page on the client with a search box. The link only shows for admins.

## What's in week 3

- **Cohorts and domains.** A cohort has a name, a start date and a list of domains. An admin can create and delete cohorts and add or remove domains.
- **Interns belong to a cohort.** An intern's domain has to be one of the domains of their cohort. A domain that interns are using can't be removed, and a cohort that still has interns can't be deleted (both give 409).
- **Pagination and filters.** The interns list comes in pages of 10 and can be filtered by cohort, domain and status, on top of the search.
- **CSV import.** An admin uploads a csv file with the columns `name, email, password, domain`. Every row is checked on its own. Good rows are saved, bad rows are listed with the row number and the reason. A 60-row file with 5 bad rows imports 55 and reports the 5.
- **Client.** New pages for cohorts and the CSV import, filters and a page counter on the interns list, a top bar, and a stylesheet.

## What's in week 4

- **Tasks.** An admin creates a task for a cohort, a domain and a week number (1 to 8). A task has a title, a brief, a release date and a due date. There can only be one task for each cohort, domain and week, and the domain has to be one of the cohort's domains.
- **My tasks.** An intern sees the tasks of their own cohort and domain, but only the ones that have been released. A task that is released in the future is not in the list at all.
- **Submitting.** An intern sends 1 to 5 links and an optional note. Sending again before the deadline replaces the first submission.
- **The deadline rules.** A task that isn't released yet refuses submissions (403). After the due date there are 3 extra days where a submission is still taken and marked as late. After that it is refused (403).
- **The task card test.** An intern can submit to the current task but not to a future one. Both cases are in the tests.
- **Admin.** An admin can see who submitted to a task, with their links and notes, and can't delete a task that already has submissions (409).
- **Client.** A Tasks page for admins and a My tasks page for interns, with a status for every task (open, late or closed).
- **132 tests** in total.

## What's in week 5

- **Reviews.** A reviewer opens a submission and gives a score from 0 to 5 for four things (correctness, code quality, completeness and communication), picks a decision (`approved` or `changes_requested`) and writes feedback of at least 10 characters. There is only one review for each submission, so a second one gives 409.
- **The reviewer's queue.** The queue lists the submissions that have no review yet, oldest first. A reviewer only sees the submissions of their own domain, and an admin sees all of them.
- **Reviewer domains.** A user now has an optional `domain`. Only reviewers use it. An admin makes someone a reviewer, and sets their domain, with `PATCH /api/reviews/reviewers/:userId`.
- **The intern's timeline.** An intern sees one card for each released task of their own cohort and domain, with a status (not submitted, overdue, submitted, approved or changes requested) and, when there is a review, the scores, the feedback and the name of the reviewer. The reviewer's email is never sent.
- **The task card test.** A reviewer reviews a submission and the intern sees the feedback. This is in the tests, and I also checked it by hand in the browser.
- **Client.** A Reviews page and a review form for reviewers and admins, and a Timeline page for interns. Both links only show for the right role.
- **139 tests** in total (7 new ones for reviews).

## What's in week 6

- **Certificates.** When an intern's 8th task gets an approved review, a certificate is made automatically. It has a long random code (24 random bytes, 32 characters, never a number that counts up). An intern can only have one certificate, and a review that asks for changes does not count.
- **The PDF.** An intern can download the certificate as a PDF with their name, the domain, the date, the code and a QR code.
- **The public check.** `GET /api/verify/:code` needs no login. It returns the holder, the domain and the date for a real code, and "not found" for a wrong one. The page `/verify/:code` shows the same thing, and it is outside the login layout.
- **The intern's dashboard.** A card with 8 progress segments, and when the certificate exists, buttons to download the PDF, copy the verify link and open the verify page.
- **A new look.** A design system (colors, spacing, animated cards, buttons, page transitions, a 0 to 5 score selector and loading skeletons) made with the Motion library.
- **A demo script.** `npm run seed:demo` makes an intern with 7 approved weeks, so the certificate can be made live by approving the 8th.
- **151 tests** in total (12 new ones).

## What's in week 7

- **A scheduler.** Every full hour (and once when the server starts, to catch up), a job releases the tasks whose time has come, closes the tasks whose late days are over, and reminds reviewers who have work waiting. Each step marks what it did (`releasedAt`, `closedAt`, `lastReminderAt`), so running it twice never does anything twice.
- **Mail.** Interns get a mail when a task opens, when it is reviewed, and when the certificate is ready. Reviewers get a reminder, once a day at most. In development the mails go to a free Ethereal inbox, and in the tests to a list in memory. A problem with a mail never breaks the request that started it.
- **An audit log.** Logins, failed logins, registrations, every change to interns, cohorts and tasks, imports, reviews, certificates and everything the scheduler does are written down. Only an admin can read it, in the portal or at `GET /api/audit`, and nothing can change or delete an entry.
- **Security.** Rate limits (login 10 tries in 15 minutes, the public certificate check 30 a minute, 600 for the rest of the API), CORS only for my own client, strict helmet settings, a 100 kb body limit, `no-store` on every API answer, and one error handler that never shows the real error to the caller.
- **The security checklist.** I went through the OWASP Top 10:2025 and wrote down what is done, where, and what is still open: [docs/security.md](docs/security.md).
- **A simulated 8 week internship.** One test moves a fake clock through 8 weeks and checks every release, deadline, review, mail, audit entry and the certificate.
- **Tests.** 200 tests in total (35 new ones in week 7).
-

## What's in week 8

- **Playwright tests** for the main flows (7 tests) on top of the Jest and Supertest API tests (200 tests).
- **Docker.** `docker compose up` starts MongoDB, the server and the client.
- **CI.** GitHub Actions runs the API tests and the Playwright tests on every push.
- **Deployment.** The root `Dockerfile` builds one image where the server also serves the React app.
- Design summary: [docs/design.md](docs/design.md). API: [docs/openapi.yaml](docs/openapi.yaml).

## Run with Docker

Put `JWT_SECRET=<a long random string>` in `.env`, then:

```bash
docker compose up -d --build --wait
```

Open http://localhost:8080.

End-to-end tests (add `AUTH_RATE_LIMIT=100` to `.env` first, because they log in many times):

```bash
cd e2e
npm ci
npx playwright install chromium
npm test
```

## Deploy (Render free tier)

1. Make a free MongoDB Atlas cluster and allow access from `0.0.0.0/0` under Network Access.
2. On Render: New, Web Service, choose this repo, language **Docker**, instance type **Free**.
3. Environment variables: `MONGO_URI` (ends in `/ops-portal-live`), `JWT_SECRET`, `CLIENT_URL` (your `https://...onrender.com` address, no slash at the end), `TRUST_PROXY=1`.
4. Deploy and open `/api/health`. It should answer `{"status":"ok"}`.

Free tier limits: the service sleeps after 15 minutes without visitors (the first request then takes about a minute, and scheduled jobs do not run while asleep), and SMTP ports 25, 465 and 587 are blocked, so mail is only shown when running locally.

## Tech used

Node.js, Express, MongoDB (Atlas) with Mongoose, TypeScript, Zod, JWT, bcrypt, helmet, cors, multer, csv-parse, React with Vite, React Router, Jest and Supertest, pdfkit (the PDF, version 0.20) and qrcode (the QR code)
, Motion (animations and page transitions), node-cron (the scheduler)
, nodemailer, with Ethereal as the test inbox
, express-rate-limit (rate limits)

## Folder structure

```
server/
  src/
      models/        User, Intern, Cohort, Task, Submission, Review ,Certificate, AuditLog
    controllers/   auth, intern, cohort, import, task, submission, review, certicate and verify logic, audit logic
    routes/        /api/auth, /api/interns, /api/cohorts, /api/tasks, /api/my-tasks, /api/reviews, /api/certificates and /api/verify, /api/audit
    middleware/    requireAuth, requireRole, rate limits, error handler
    services/      token helpers (sign and verify), certificate codes and rules, certificate pdf, scheduler, mail, mail templates, notifications, audit, task time rules
    app.ts         builds the express app
    server.ts      connects to MongoDB and starts the server
  tests/           auth, intern, cohort, import, task, submission and review tests
      scripts/       the demo seed script, sendTestMail, runJobs
  client/
  src/
    api/           calls to the server
    pages/         login, dashboard, interns, import, cohorts, tasks, my tasks, review queue, review, timeline pages and verify page
    components/    Layout (top bar), ProtectedRoute, CohortCard, MyTaskCard, certificate card, score selector, skeleton, page transition
    routes.tsx
docs/              diagrams, screenshots and a sample csv
.env.example
```

## How to run it

You need Node 20 or newer and a MongoDB database. I used a free Atlas cluster.

1. Clone the repo and open it:

   ```bash
   git clone https://github.com/Zaib058/zalvantic-ops-portal-zaib-fatima.git
   cd zalvantic-ops-portal-zaib-fatima
   ```

2. Make your own `.env` file in the root folder (next to `.env.example`) and fill it in:

   ```
   PORT=5000
   MONGO_URI=your atlas connection string, ending in /ops-portal
   JWT_SECRET=a long random string
   MONGO_URI_TEST=same string but ending in /ops-portal-test
   CLIENT_URL=http://localhost:5173

   ```

   You can make a secret with:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

   The `.env` file is ignored by Git, so it never gets pushed.
   For mail, leave the `SMTP_*` and `MAIL_FROM` lines empty to get an automatic Ethereal test account, or paste the settings of your own account from https://ethereal.email/create. Mail never reaches real people in development. Other settings: `SCHEDULER=off` turns the scheduler off, and `TRUST_PROXY=1` must be set when the server runs behind a proxy (for example when deployed), or all visitors would share one rate limit.

3. Start the backend:

   ```bash
   cd server
   npm install
   npm run dev
   ```

   It should print `mongodb connected` and `server running on port 5000`.

4. In a second terminal, start the frontend:

   ```bash
   cd client
   npm install
   npm run dev
   ```

   Then open http://localhost:5173.

5. There is no register page yet, so make a user first with Postman or Thunder Client. Send a `POST` to `http://localhost:5000/api/auth/register` with this JSON body:

   ```json
   {
     "name": "Test User",
     "email": "test@example.com",
     "password": "password123"
   }
   ```

6. To get an admin, open the user in the Atlas `users` collection and add a field `role` with the string value `admin`. Registering can never make an admin, on purpose. After that, log in on the client.

7. Make a cohort on the Cohorts page, for example "Batch 2026-27" with the domains "MERN / MEAN Stack" and "UI / UX Design".

8. Add interns by importing a csv file on the Interns page (button "Import from CSV"). The file needs the columns `name,email,password,domain`, and every domain has to be one of the cohort's domains. There is a ready made example: run `node docs/make-sample-csv.js` and it writes `docs/sample-interns.csv`, a file with 60 rows where 5 are bad. The interns it imports can log in with the password `password123`.

9. Make tasks on the Tasks page. Then log out and log in as one of the imported interns (for example `intern2@example.com`) to see them on the My tasks page and to submit.

10. To try the reviews, make a reviewer. Register a user (for example `reviewer@example.com`), then log in as the admin and send a `PATCH` to `http://localhost:5000/api/reviews/reviewers/<the user id>` with the body `{ "domain": "MERN / MEAN Stack" }`. The domain has to be the same as the domain of the task. Log in as that reviewer, open **Reviews** and review a submission. Then log in as the intern who sent it and open **Timeline** to see the feedback.

11. To see a certificate without approving eight weeks by hand, run `cd server && npm run seed:demo -- "Your Name"`. Log in as `certreviewer@demo.com` (password `password123`), open **Reviews** and approve the week 8 submission. Then log in as `certdemo@demo.com` and the certificate is on the dashboard.

12. To see the mail, run `cd server && npm run mail:test`. The console prints a link where you can read the mail.
13. To run the scheduler once by hand, run `cd server && npm run jobs:run`. It prints how many tasks it released and closed and how many mails it sent. Running it again prints zeros.

## How to run the tests

```bash
cd server
npm test
```

The whole run is about 200 tests and takes around 10 minutes, because every test talks to the database over the internet. The tests switch the rate limits off, except the tests that check them (`RATE_LIMIT=on`), and no mail is sent: it goes to a list in memory.

![All 200 tests passing](docs/screenshots/week5-09-tests-passing.png)

## API

| Method | Route                              | Who can call it | What it does                                                                                 |
| ------ | ---------------------------------- | --------------- | -------------------------------------------------------------------------------------------- |
| GET    | `/api/health`                      | anyone          | checks that the server is running                                                            |
| POST   | `/api/auth/register`               | anyone          | creates a user (always an intern)                                                            |
| POST   | `/api/auth/login`                  | anyone          | returns an access token and the user                                                         |
| GET    | `/api/auth/me`                     | logged in       | returns the logged in user and their role                                                    |
| POST   | `/api/cohorts`                     | admin           | creates a cohort (name, startDate, domains)                                                  |
| GET    | `/api/cohorts`                     | admin           | lists the cohorts                                                                            |
| GET    | `/api/cohorts/:id`                 | admin           | returns one cohort                                                                           |
| PATCH  | `/api/cohorts/:id`                 | admin           | updates the name, start date or domains                                                      |
| DELETE | `/api/cohorts/:id`                 | admin           | deletes a cohort that has no interns                                                         |
| POST   | `/api/interns`                     | admin           | creates an intern from a user id, a cohort id and a domain                                   |
| GET    | `/api/interns`                     | admin           | lists interns, with `search`, `cohort`, `domain`, `status`, `page` and `limit`               |
| GET    | `/api/interns/:id`                 | admin           | returns one intern                                                                           |
| PATCH  | `/api/interns/:id`                 | admin           | updates the domain or the status                                                             |
| DELETE | `/api/interns/:id`                 | admin           | deletes an intern                                                                            |
| POST   | `/api/interns/import`              | admin           | imports interns from a csv file (form fields `cohortId` and `file`)                          |
| POST   | `/api/tasks`                       | admin           | creates a task (cohortId, domain, weekNumber, title, brief, releaseAt, dueAt)                |
| GET    | `/api/tasks`                       | admin           | lists the tasks, with `cohort` and `domain` filters                                          |
| GET    | `/api/tasks/:id`                   | admin           | returns one task                                                                             |
| PATCH  | `/api/tasks/:id`                   | admin           | updates the title, brief or the dates                                                        |
| DELETE | `/api/tasks/:id`                   | admin           | deletes a task that has no submissions                                                       |
| GET    | `/api/tasks/:id/submissions`       | admin           | lists the submissions of a task, with the name and email of the intern                       |
| GET    | `/api/my-tasks`                    | an intern       | lists the released tasks of my cohort and domain, with a status and my submission            |
| POST   | `/api/my-tasks/:taskId/submission` | an intern       | sends or replaces my links and note for a task                                               |
| GET    | `/api/reviews/queue`               | reviewer, admin | lists the submissions without a review, for my domain (admin: all)                           |
| GET    | `/api/reviews/submissions/:id`     | reviewer, admin | returns one submission with its task, intern and review                                      |
| POST   | `/api/reviews/submissions/:id`     | reviewer, admin | saves a review (scores, decision, feedback), 409 if it already has one                       |
| GET    | `/api/reviews/timeline`            | an intern       | lists my released tasks, with my submission, my review and a status                          |
| PATCH  | `/api/reviews/reviewers/:userId`   | admin           | makes a user a reviewer of one domain                                                        |
| GET    | `/api/certificates/mine`           | an intern       | my progress (approved of 8) and my certificate, if I have one                                |
| GET    | `/api/certificates/mine/pdf`       | an intern       | downloads my certificate as a PDF file, 404 if I have none                                   |
| GET    | `/api/verify/:code`                | nobody (public) | holder, domain and date of a real certificate, 404 `not found` for any other code            |
| GET    | `/api/audit`                       | admin           | the audit log, newest first. Filters: `action` (start of the name), `actor`, `page`, `limit` |
| GET    | `/api/audit/actions`               | admin           | the names of the actions that exist, for a filter list                                       |

Protected routes expect the header `Authorization: Bearer <token>`. No token gives 401, and the wrong role gives 403.

The interns list answers with `{ data, page, limit, total, totalPages }`.

## How it works

These diagrams explain each part in a bit more detail.

### Setup and structure

![Setup and structure](docs/images/1-setup-and-structure.png)

The folders follow the structure from the brief. `app.ts` only builds the express app and `server.ts` is the one that starts it. I kept them apart so the tests can use the app without opening a real port.

### Data and register

![Data and register](docs/images/2-data-and-register.png)

Secrets stay in `.env` and only `.env.example` goes to GitHub. When someone registers, Zod checks the input first, then the email is checked for duplicates, and the password is hashed with bcrypt before saving. The real password is never stored and the hash is never sent back.

### Login, the protected route and the tests

![Login, gate and tests](docs/images/3-login-gate-and-tests.png)

Login compares the typed password with the stored hash and returns a token that lasts 15 minutes. A wrong email and a wrong password give the same error on purpose. The `requireAuth` middleware reads the `Bearer` token, checks the signature and the expiry, and only then lets the request reach the controller.

### Client, security and lessons

![Client, security and lessons](docs/images/4-client-security-lessons.png)

### Roles and the intern routes (week 2)

![Roles and intern routes](docs/images/5-roles-and-intern-routes.png)

`requireAuth` answers "who are you?" and `requireRole` answers "are you allowed?". They run in that order, so a missing or bad token gives 401 and the wrong role gives 403. The role is read from the database on every request, not from the token, so if I change someone's role in Atlas it works straight away.

### Cohorts, the interns list and the import (week 3)

![Cohorts, list and import](docs/images/6-cohorts-list-and-import.png)

An intern only stores the id of its user and the id of its cohort, plus a domain and a status. The name and email stay in the users collection and the cohort name stays in the cohorts collection. They are filled in with `populate` when an intern is sent back, without the password hash.

The domain lives inside the cohort as a list. That makes the three rules easy to check: the domain of an intern has to be in the list, a domain can't be taken out of the list while an intern uses it, and a cohort can't be deleted while it has interns.

The import goes through the file row by row. A broken file or missing columns is a 400 for the whole request, but a bad row only ends up in the `errors` list with its row number (row 1 is the header, so the first person is row 2).

### Tasks and submissions (week 4)

![Tasks and submissions](docs/images/7-tasks-and-submissions.png)

A task belongs to a cohort and a domain, and a submission belongs to a task and to an intern. An intern only gets the tasks that match their own cohort and domain, and only the ones that have been released. This is done with a database query on `releaseAt`, so a task in the future is never sent to the intern at all.

Every task goes through three phases. Until `releaseAt` it can't be used. Between `releaseAt` and `dueAt` it is `open`. After `dueAt` it is `late` for 3 more days, and then it is `closed`. The status is worked out on the server every time, with the time of the request, so the client can't change it. The 3 extra days are a constant in `submissionController.ts`, so it is easy to change.

When an intern submits, the server runs six checks in this order: the user has to be an intern, the links and the note have to be valid, the task has to belong to the intern's cohort and domain (a task of someone else gives the same 404 as a task that doesn't exist), the task has to be released, and the deadline plus the extra days must not have passed. Then the submission is saved, or replaces the first one if there already is one. The links must start with `http://` or `https://`, so an address like `javascript:...` can never end up as a link on the admin page.

### Reviews and the timeline (week 5)

![Reviews and timeline](docs/images/8-reviews-and-timeline.png)

A review belongs to one submission, and the submission field is `unique`, so the database itself stops a second review. The review stores the id of the reviewer, the four scores, the decision and the feedback. The names are filled in with `populate` when the data is sent back.

A reviewer is a user with the role `reviewer` and a `domain`. The queue is made by first finding the tasks of that domain, then the submissions of those tasks that don't have a review yet. This is checked on the server for every request, so a reviewer from another domain gets 403 even if they type the address of a submission by hand. An admin has no domain, and sees everything.

When a review is saved, the server runs seven checks in this order: the role, the body (Zod), that the reviewer has a domain, that the submission exists, that its task is in the reviewer's domain, that it has no review yet, and then it saves. The role and the user id are read from `res.locals`, which `requireAuth` and `requireRole` fill in, like in the other routes.

The timeline starts from the released tasks of the intern's own cohort and domain, then adds the intern's own submissions and the reviews of those submissions. The status is worked out on the server: `approved` or `changes_requested` if there is a review, `submitted` if there is only a submission, `overdue` if the due date has passed with nothing sent, and `not_submitted` otherwise.

### Certificates and verification (week 6)

![Certificates and verification](docs/images/9-certificates-and-verification.png)

An intern can only have one certificate: `intern` is `unique` in the model, and so is `code`. After a review is saved with the decision `approved`, the server counts the approved weeks of the intern's own cohort and domain. At 8 it makes the certificate. If the check runs again it returns the same certificate and never makes a second one. A problem while making the certificate can't fail the review, because the review is already saved.

The code is made with `crypto.randomBytes(24)` written in `base64url`. Nobody can guess the next one, and an intern can't see anybody else's.

The PDF is drawn with pdfkit, and the QR code with qrcode. The QR code holds `CLIENT_URL/verify/<code>`. I tested this by scanning the QR code from the PDF.

The verify route is public on purpose, so it sits without `requireAuth`. It only sends `holder`, `domain` and `issuedAt`, so there are no emails and no ids. A code with a wrong format gets the same "not found" as a code that doesn't exist, without asking the database. On the client, the verify page is outside the layout with the menu, so a visitor sees only the certificate.

### Automation, mail and the audit log (week 7)

![Automation and security](docs/images/10-automation-and-security.png)

**The scheduler.** `runScheduledJobs(now)` does three steps in order: release, close, remind. `now` can be set, which is how the tests move the clock. Before a step acts on a task, it "claims" it with one database update (`releasedAt` or `closedAt` from `null` to the time). Only one run can win that update, so if the job runs twice or on two servers, a task is still released and mailed once. A task that should have been released more than 7 days ago (for example because the server was off) is marked as released without sending mails, so nobody gets a flood of old mails.

**Mail.** One service sends every mail with nodemailer and never throws. The templates escape names and titles, so nobody can put HTML into a mail. In the tests nothing is sent: each mail goes to an `outbox` list that the tests read.

**The audit log.** `writeAudit` writes who (`actor`, or nothing when the system did it), what (`action`, like `review.created`), on what, the IP and a few safe details. Any key that sounds like a secret (password, token, hash) is never written, long text is cut, and a failed write only prints a message in the console. The API only has `GET`, so an entry can't be changed or deleted from the outside.

### Security (week 7)

The full checklist is in [docs/security.md](docs/security.md). The main changes in the code: `helmet` with `default-src 'none'`, CORS only for `CLIENT_URL` (it was open to every website before), `express.json({ limit: "100kb" })`, `Cache-Control: no-store` on `/api`, rate limits per kind of route, and a last error handler that answers `400`, `413`, `404` or `500` in json and writes the real error only in the server console.

## Trying it by hand

### Week 1: login and the fake token

**1. Login page**

![Login page](docs/screenshots/01-login-page.png)

**2. After logging in, the dashboard calls `/api/auth/me` and shows my name**

![Logged in](docs/screenshots/02-logged-in.png)

**3. The token is saved in local storage (I blurred the value)**

![Token in local storage](docs/screenshots/03-token-in-local-storage.png)

**4. I replaced the token with a fake one from the console**

![Fake token](docs/screenshots/04-fake-token-set.png)

**5. After a refresh the server answers 401, the token is cleared and I'm sent back to the login page**

![Redirected to login](docs/screenshots/05-redirected-to-login.png)

### Week 2: admin and intern

**1. The admin sees the list of interns**

![Interns list](docs/screenshots/week2-01-admin-interns-list.png)

**2. Searching for "sara" leaves one row**

![Search](docs/screenshots/week2-02-search-sara.png)

**3. A search with no match says so**

![No results](docs/screenshots/week2-03-no-results.png)

**4. Logged in as an intern, there is no link to the interns page**

![Intern dashboard](docs/screenshots/week2-04-intern-dashboard.png)

**5. If the intern types the address by hand, the server still says no (403)**

![Intern blocked](docs/screenshots/week2-05-intern-forbidden.png)

### Week 3: cohorts, pages and the import

**1. The new login page with the stylesheet**

![Login page](docs/screenshots/week3-00-login.png)

**2. The interns list has pages, and filters for cohort, domain and status**

![Interns list](docs/screenshots/week3-01-interns-list.png)

**3. The search works together with the pages**

![Search](docs/screenshots/week3-02-search.png)

**4. The cohorts page, with the domains as chips that can be added and removed**

![Cohorts](docs/screenshots/week3-03-cohorts.png)

**5. Taking out a domain that an intern uses is refused by the server**

![Domain rule](docs/screenshots/week3-04-domain-rule.png)

**6. A csv with 5 rows: 2 are imported, and the 3 bad rows are listed with the reason**

![Import result](docs/screenshots/week3-05-import-result.png)

**7. The task card test: 60 rows, 5 of them bad. 55 are imported and the 5 are reported (Thunder Client)**

![Import response](docs/screenshots/week3-09-import-api-response.png)

**8. An intern sees no links to the admin pages**

![Intern dashboard](docs/screenshots/week3-06-intern-dashboard.png)

**9. And if an intern types the address of the interns page, the server still says no**

![Intern blocked](docs/screenshots/week3-07-intern-blocked.png)

### Week 4: tasks and submissions

**1. The admin's Tasks page: a form to create a task and the list of tasks**

![Tasks page](docs/screenshots/week4-01-tasks-page.png)

**2. The admin's list of tasks from the API (Thunder Client)**

![Task list](docs/screenshots/week4-09-admin-task-list.png)

**3. What an intern sees on My tasks. Weeks 1 and 2 are closed, week 4 is open and already has a submission. Week 6 is not released yet, so it is not in the list at all**

![My tasks](docs/screenshots/week4-02-my-tasks.png)

**4. Submitting to the current task works (201)**

![Submit](docs/screenshots/week4-03-submit-201.png)

**5. Sending again replaces the first submission (200)**

![Send again](docs/screenshots/week4-04-send-again-200.png)

**6. A task after its deadline refuses the submission (403)**

![Deadline](docs/screenshots/week4-05-deadline-403.png)

**7. A link that doesn't start with http or https is refused (400)**

![Link check](docs/screenshots/week4-06-link-check-400.png)

**8. A user who is not an intern, like the admin, gets 403 on the intern routes**

![Not an intern](docs/screenshots/week4-07-not-an-intern-403.png)

**9. The other half of the task card test: a task that is not released yet refuses the submission (403)**

![Future task](docs/screenshots/week4-10-future-task-403.png)

### Week 5: reviews and feedback

**1. The reviewer's queue: submissions that are waiting for a review**

![Review queue](docs/screenshots/week5-01-review-queue.png)

**2. The review form refuses a review with a missing score**

![Validation](docs/screenshots/week5-02-validation-message.png)

**3. The review form with the four rubric scores, a decision and feedback**

![Review form](docs/screenshots/week5-03-review-form.png)

**4. What the intern sees before the review: "Waiting for review"**

![Timeline waiting](docs/screenshots/week5-04-timeline-waiting.png)

**5. The task card test: the intern sees the scores and the feedback of the reviewer**

![Timeline feedback](docs/screenshots/week5-05-timeline-feedback.png)

**6. An admin makes a user a reviewer of one domain (Thunder Client)**

![Set reviewer](docs/screenshots/week5-06-set-reviewer.png)

**7. A second review for the same submission is refused (409)**

![Second review](docs/screenshots/week5-07-review-409.png)

**8. An intern can't open the reviewer's queue (403)**

![Intern blocked](docs/screenshots/week5-08-intern-403.png)

### Week 6: certificates and verification

**1. An intern with 7 of 8 weeks approved**

![Progress](docs/screenshots/week6-01-progress.png)

**2. The reviewer's queue: the last submission waits**

![Queue](docs/screenshots/week6-02-review-queue-week-8.png)

**3. After the 8th approval the certificate is ready**

![Ready](docs/screenshots/week6-03-certificate-ready.png)

**4. The certificate as a PDF, with its QR code**

![PDF](docs/screenshots/week6-04-certificate-pdf.png)

**5. The verify page in a private window: no login needed**

![Valid](docs/screenshots/week6-05-verify-valid.png)

**6. A code that doesn't exist: not found**

![Not found](docs/screenshots/week6-06-verify-not-found.png)

**7. The same checks against the API: 404 for a wrong code**

![API 404](docs/screenshots/week6-07-api-not-found.png)

![API 404 again](docs/screenshots/week6-08-api-not-found-2.png)

**8. The timeline with the reviews of all 8 weeks**

![Timeline](docs/screenshots/week6-10-timeline-reviews.png)

**9. All tests passing**

![Tests](docs/screenshots/week6-09-tests-passing.png)

### Week 7: automation, mail, audit log and security

**1. The mail service tests**

![Mail tests](docs/screenshots/week7-01-mail-tests-passing.png)

**2. A mail in the Ethereal inbox: the next task is open**

![Task mail](docs/screenshots/week7-02-ethereal-task-mail.png)

**3. The scheduler tests**

![Scheduler tests](docs/screenshots/week7-03-scheduler-tests-passing.png)

**4. The scheduler starts with the server**

![Scheduler running](docs/screenshots/week7-04-scheduler-running.png)

**5. The release mails in the inbox**

![Inbox](docs/screenshots/week7-05-ethereal-inbox.png)

**6. Running the jobs by hand**

![Jobs run](docs/screenshots/week7-06-jobs-run.png)

**7. The certificate mail after the 8th approved review**

![Certificate mail](docs/screenshots/week7-07-certificate-mail.png)

**8. The audit log in the database**

![Audit collection](docs/screenshots/week7-08-audit-collection.png)

**9. The audit log page for admins**

![Audit page](docs/screenshots/week7-10-audit-page.png)

**10. Security headers, the rate limit and CORS (Thunder Client)**

![Headers](docs/screenshots/week7-11-response-headers.png)

![Rate limit](docs/screenshots/week7-12-rate-limit-429.png)

**11. Security and rate limit tests**

![Security tests](docs/screenshots/week7-09-security-tests-passing.png)

**12. The simulated 8 week run and all the tests**

![Simulation](docs/screenshots/week7-14-simulation-passing.png)

![All tests](docs/screenshots/week7-15-all-tests-passing.png)

## Things I know are not perfect yet

- The token is stored in `localStorage`. Scripts injected into the page could read it, so httpOnly cookies would be safer.
- There are only access tokens that expire after 15 minutes. Refresh tokens are planned for a later week.
- There is no register page on the client yet, and a single intern can only be added through the API or the csv import, not from a form.
- The first admin has to be made by hand in Atlas.
- A review can't be edited or deleted after it is saved. If a reviewer makes a mistake, it has to be fixed in the database.
- The scores are a fixed rubric of four items from 0 to 5. The rubric can't be changed from the portal.
- A reviewer's domain can only be set through the API (`PATCH /api/reviews/reviewers/:userId`). There is no page for it yet.
- The reviewer's queue is not paginated, so it will get long if there are many submissions.
- Nobody gets an email when a review is saved. Emails are planned for week 7.
- A review with the decision `changes_requested` can't be answered with a new submission and a second review yet, because there is only one review for each submission.- The import is slow. 55 rows took about 13 seconds, because every password is hashed and saved one after the other. That is why the file is limited to 200 rows and 1 MB. Saving the rows in batches would be faster.
- The csv has the password of every intern in plain text. That is fine for the synthetic data I use here, but a real portal would send an invitation email instead. I'm planning that for week 7.
- Cohorts, interns and tasks can't be edited in the client yet. They can be created and deleted there, and for cohorts the domains can be changed. The API can update all of them.
- A task is released by its date only. Nothing happens automatically, and nobody gets an email. The automatic release with node-cron is planned for week 7.
- A submission is only a list of links and a note. There is no file upload.
- The 3 extra days for late submissions are a constant in the code and not a setting.
- The dates are saved in UTC and shown in the time zone of the browser.
- The client has no tests yet.
- The QR code points to `CLIENT_URL`. While the app only runs on my computer, that is `localhost`, so a phone can't open it. It will work after the deployment in week 8.
- Certificates can't be cancelled or issued again. If a review was wrong, it has to be fixed in the database.
- The verify route has no rate limit yet. The code can't be guessed, but the limit is planned for week 7.
- Names with letters outside basic English (for example Urdu or Arabic) won't show on the PDF, because it uses the built-in PDF fonts.
- The intern's status doesn't change to `completed` when the certificate is made.
- If the server stops while it is sending the mails of a released task, the task is already marked as released, so the mails that were not sent yet are never sent. I chose this (at most once) over sending a mail twice. A real queue would fix it.
- The scheduler runs inside the API process. Two servers would both run it; the "claim" step stops double mails, but a separate worker would be cleaner.
- Mails are sent while the request waits (about a second with Ethereal when a review is saved). A queue would remove that wait.
- The rate limits are kept in the memory of the server: they start again at a restart, and two servers would not share them.
- The audit log is in the same database as the data, and nothing warns anybody when something looks wrong (for example many failed logins).
- CORS allows exactly one website, `CLIENT_URL`.
- Mail only goes to the Ethereal test inbox. Nobody gets a real mail until real SMTP settings are used.
- There is still no password reset and no lockout of one account after many failures.
-

## Learning log

**Week 1**

- Git: my first `git push` failed with "No configured push destination". My folder wasn't connected to the GitHub repo, so I cloned the repo again and copied my files in.
- Windows: `Invoke-RestMethod` doesn't work in cmd, only in PowerShell, so I used curl and later Thunder Client.
- The server didn't start at first, and curl said "failed to connect". I had forgotten to run `npm run dev` before testing.
- Tests: the tests with `mongodb-memory-server` timed out on my laptop, because it couldn't start a temporary database. I switched to a second database on Atlas just for tests, and then all 12 passed.
- Secrets: I pasted a connection string with my password in a chat by mistake, so I changed the password straight away. Now I check `git status` before every commit to make sure `.env` isn't in it.
- Still unclear: I'm still a bit confused about how the tests run in the terminal, mainly how Jest and Supertest work together.

**Week 2**

- Roles: my old test user had no `role` field in Atlas, so the dashboard said "Role: intern" and the admin link was missing. I added `role: admin` by hand in Atlas.
- Thunder Client: I called `/api/login` instead of `/api/auth/login` and got a 404. Earlier a request with keys that had no quotes gave a `entity.parse.failed` error, because JSON needs quotes around the keys.
- Tests: 3 tests failed with 400 instead of 200. In my test helper I used `res.body.id`, but Mongoose sends `_id`, so the test called `/api/interns/undefined`. Changing one word fixed it. The tests caught it before the client did.
- Mongoose printed a warning that the `new` option is deprecated. I replaced it with `returnDocument: "after"`.
- Git: VS Code showed `master` in the status bar and my client files as untracked. The `client` folder had its own hidden `.git` folder with no commits. I checked it with `git -C client log`, then removed that folder, and the files showed up in the real repo again.
- Search: the search text becomes a regular expression, so I escape special characters first. I added a test that searches for `(*` to make sure it doesn't crash.

**Week 3**

- Ids: I typed an id by hand and lost one character, so the server answered 400 "invalid id". Copying and pasting the id fixed it. Another time I used a user id in a cohort url and got a 404, because the cohort doesn't have that id. There are three kinds of ids in this project (user, intern and cohort), so I check which response an id came from before using it.
- Testing the rules: I tested "can't remove a domain that interns use" while no intern pointed at the cohort yet. The server allowed it, and the delete test even deleted my cohort. The rules only work when there is data, so I made a new cohort and created the interns first. After that both rules answered 409.
- Pagination: the list answers with an object (`data`, `page`, `total` and so on) instead of an array. Three tests and the interns page had to change because of that.
- Uploading a file: in Thunder Client the file goes in the Form tab, in the Files part, with the field name `file`, and the cohort id is a normal form field.
- Speed: the import of 55 rows took 13 seconds, because the passwords are hashed one by one. I added a "Importing..." message on the page and a limit of 200 rows, and I wrote the speed down as something to improve.

**Week 4**

- Validation: my first `POST /api/tasks` only had the cohort id in the body, and the server answered 400 with a list of everything that was missing. Reading that list was an easy way to see which fields a task needs.
- Copy and paste: I made the week 6 task by copying the week 4 body, so its title had a typo and it still had the week 4 brief. I fixed it with a PATCH, which also tested the update route. I also gave weeks 1 and 2 the same dates, so both were closed.
- Time zones: I sent the dates as midnight UTC, and the pages show 5:00 AM, because my laptop is 5 hours ahead of UTC. The server saves UTC and the browser shows its own time.
- Testing the late rule: a task is only "late" for 3 days after its due date, so a task I make by hand stops being late after a few days. In the tests I count the dates from the current time (for example "due 1 day ago"), so they always work.
- The task card test: the server decides what an intern can see. The list of tasks doesn't even contain a future task, and a direct submission to it gives 403. The page doesn't hide anything on its own.

  **Week 5**

- Tests: after I added the review code, 118 of my 137 tests failed, including the old login tests. I first thought my new test file was wiping the shared test database. I took it out of the run and the old tests still failed. The real cause was in `User.ts`: `domain` was `required: true`. Register doesn't send a domain, so every save failed and the server answered 500. Making `domain` optional fixed it, and the old suites went green again. I found it by stashing my changes and running only `auth.test.ts`.
- Auth: my first review routes read the user from `req.user`, but this project puts the user id and role in `res.locals`. That would have given 403 on every route. I changed the controller to read `res.locals` and used the existing `requireRole` middleware.
- Test helpers: my first review tests made users in their own way. The second version uses the helpers from the earlier weeks (`createUserAndLogin`, `createCohort`, `createInternUser`, `createTask`), so the test data is the same everywhere.
- Thunder Client: I made the demo intern profile with the id of the reviewer user instead of the intern user, so the reviewer had an intern profile. I made a new one with the right user id. Copying ids from the right response matters: there are users, interns, cohorts, tasks and submissions, and every one has its own id.
- Permissions: a reviewer can only review the submissions of their own domain. I tested this with a second reviewer from another domain, and it gives 403 on the review and an empty queue.
- Timeline: the same intern route shows the whole story of a task (not submitted, overdue, submitted, approved), so I work out the status on the server and not in the page.
- Still unclear: what should happen when a reviewer asks for changes and the intern sends the work again? Right now there is only one review for each submission. I will think about this before week 6, because the certificate needs all 8 tasks to be approved.

**Week 6**

- `certificateService.ts` was saved as `CertificateService.ts`. Windows doesn't care about capital letters, but TypeScript warned about it and Linux (my CI in week 8) would break. I renamed the file in two steps, through a temporary name.
- I ran `npx jest` in the project root and not in `server`, so `npx` tried to install a new Jest. I learned to check which folder the terminal is in.
- All tests failed after I installed `pdfkit`. The newest version (0.21) needs `fontkit` 3, which is ESM-only, and Jest can't load it. I pinned `pdfkit` to 0.20, which uses `fontkit` 2, and the tests passed again (151).
- My first verify route sat inside the protected layout, so the page showed the menu and would have sent a visitor to the login page. I only noticed because I was logged in. I moved the route next to `/login` and checked it in a private window.
- The QR code: I decoded it from the PDF to check that it holds the right address, not only that it looks like a QR code.
- Design: I added Motion for transitions. I used `useOutlet` instead of `<Outlet />` so the old page can finish its exit animation. I also respect the "reduce motion" setting.
- Still unclear: what should happen to an intern's `completed` status, and should a certificate be cancellable? I will think about it in week 7.

**Week 7**

- Ethereal: I copied the wrong fields from the Ethereal page, so the user name, the password and the sender were each in the wrong line of my `.env`. I checked every line against the page and used the copy buttons. I also learned to never show my `.env` in a screenshot, and I changed my database password and JWT secret after I did.
- The first time the scheduler ran on my real data, it sent about 60 mails to the Ethereal inbox, because my database has many test interns. I stopped the server in the middle with Ctrl+C. That showed me that a task is marked as released before its mails are sent, so a stop in the middle loses some mails. I decided that is better than sending twice, and wrote it in the limitations.
- `import.test.ts` failed with a timeout, because 55 users over the internet take longer than the 30 seconds of Jest. I gave Jest a longer timeout.
- My audit tests failed because registering and logging in the test admin are in the audit log too, so every count was too big. The tests now empty the log after they create their users.
- One of my audit edits (cohort updated and deleted) was missing from my controller, and the test showed it. It's an example of why the tests are worth writing.
- My CORS was open to every website, because I called `cors()` without settings. Now only `CLIENT_URL` is allowed.
- Without an error handler, a crash would send the default Express error page with the details. Now the caller gets a short message and the real error stays in my console.
- `express-rate-limit` warned that its default export is deprecated, so I used the named export.
- The OWASP Top 10 has a new edition (2025), and most tutorials still show the 2021 list. I used the 2025 list.
- Still unclear: should the audit log be somewhere else than the main database, and should repeated failed logins send an alert? I left both for later.
-

## Resources I used

- Git and GitHub: the Git and GitHub course by Shradha Khapra on the Apna College YouTube channel.
- Express, JWT and bcrypt: DEV Community articles and the MDN Express tutorial.
- Claude, to explain steps I didn't understand and to help with errors.

## Pull requests

- Week 1: [Week 1: Set up the project and log in](https://github.com/Zaib058/zalvantic-ops-portal-zaib-fatima/pull/1)
- Week 2: [Week 2: Add roles and the first real data](https://github.com/Zaib058/zalvantic-ops-portal-zaib-fatima/pull/2)
- Week 3: [Week 3: Organise people into cohorts and domains](https://github.com/Zaib058/zalvantic-ops-portal-zaib-fatima/pull/3)
- Week 4: [Week 4: Weekly tasks and submissions](https://github.com/Zaib058/zalvantic-ops-portal-zaib-fatima/pull/4)
- Week 5: [Week 5: Close the loop with reviews](https://github.com/Zaib058/zalvantic-ops-portal-zaib-fatima/pull/5)
- Week 6: [Week 6: Prove a certificate is real](https://github.com/Zaib058/zalvantic-ops-portal-zaib-fatima/pull/6)
- Week 7: [Week 7: Automate and harden](https://github.com/Zaib058/zalvantic-ops-portal-zaib-fatima/pull/7)
- Week 8: [Week 8: Make it shippable](https://github.com/Zaib058/zalvantic-ops-portal-zaib-fatima/pull/8)

---

site is live: https://zalvantic-ops-portal-zaib-fatima.onrender.com
Built as part of the Zalvantic Internship Programme.
