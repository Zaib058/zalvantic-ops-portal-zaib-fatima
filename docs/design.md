# Design

## Parts
- **client/**: React, Vite and TypeScript. It calls the API under `/api`.
- **server/**: Express and TypeScript: routes, controllers, services, Mongoose models.
- **MongoDB**: User, Cohort, Intern, Task, Submission, Review, Certificate, AuditLog.
- **e2e/**: Playwright tests of the main flows.

## Flow
An admin makes a cohort, interns and tasks. The scheduler releases and closes tasks. An intern submits, a reviewer scores it, and the 8th approved task issues a certificate that anyone can check at `/verify/:code`.

## Rules
- The server checks every permission. Interns see their own data, reviewers their domain, admins everything.
- Passwords are hashed with bcrypt. Certificate codes are random.
- Secrets come from environment variables.

## Deployment
Locally, Docker Compose runs nginx (client), the server and MongoDB. Live, one container serves both the API and the built client, with MongoDB Atlas.
