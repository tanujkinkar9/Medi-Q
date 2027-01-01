# Medi-Q

Medi-Q is a clinic queue-management project. Patients join a clinic queue with a name and phone number, receive a token, and can view a token-only public board. Authorized clinic staff manage patient details and queue status.

## Architecture

- **Client:** React, Vite, React Router, Tailwind CSS, Axios
- **API:** Node.js and Express
- **Database:** MongoDB with Mongoose
- **Authentication:** bcrypt password hashes and short-lived JWTs in HTTP-only cookies
- **Hosting direction:** one online API and database, with every clinic-owned record scoped by `clinicId`

Clinic owners can submit a setup request for platform review; a platform administrator must approve it before the clinic and its one-time administrator invitation are created. Administrators can also create clinics directly. Clinic administrators can invite doctors and receptionists, deactivate/reactivate staff access, and revoke open invitations. Invitation links expire after 48 hours and can be accepted only once. The project does not send email yet, so links must be shared through a secure out-of-band channel.

## Implemented workflows

- Platform admin login and clinic provisioning
- Clinic owner setup requests with explicit platform-admin approval
- Clinic admin and staff invitation acceptance
- Role-protected staff screens and API endpoints
- Patient queue join using an active-clinic dropdown (QR links preselect the clinic)
- Public queue lookup using the clinic code, with optional personal token status and wait estimate
- Public queue board and token status with no patient names or phone numbers
- Staff queue view, walk-in entry, call-next, and status updates
- Doctor breaks from 1-180 minutes with early ending; calling next clears that doctor's break
- Per-clinic daily token counters and clinic-local service dates
- Five-second polling for public and staff queue views
- Approximate wait estimates on staff dashboards and the public waiting room, including a server-calculated consultation countdown
- A break adds wait time only while all active clinic doctors are on break; when all are away, estimates use the earliest doctor's return time
- The queue still permits one active consultation per clinic; break eligibility and ownership are tracked per doctor
- Patient and staff walk-in phone numbers require exactly 10 digits starting with 6-9
- Explicit migration script for the previous single-clinic data model

## Safety and production boundary

This repository is **not ready or certified for real-patient use**. The target jurisdiction is India, but passing this repository’s tests does not establish compliance with India’s data-protection or health-care requirements. Do not enter real patient information until an independent security review, legal/privacy review by qualified India-based advisers, and clinic operational readiness approval are complete.

Before any real clinical use, this project still needs, at minimum:

- Independent threat modeling, penetration testing, and privacy review
- Confirmed legal basis, notices/consent, retention/deletion, and incident-response procedures
- Durable, shared rate-limit storage and abuse monitoring before using multiple API instances. The included limits use process memory and reset on restart.
- Tamper-resistant audit logs for staff access and changes, monitoring/alerting, backup restore tests, and an operational support plan
- Verified email delivery and safe invitation delivery; invitations can be revoked from staff management
- Staff MFA, password reset, and administrator recovery processes
- A legally reviewed patient-data retention/deletion schedule and tested deletion process
- Automated API/database integration tests and a reviewed data migration runbook
- A production deployment with HTTPS, same-site frontend/API configuration, managed database access controls, and a tested incident response

The public board shows sequential tokens, which may reveal approximate queue volume. It does not disclose patient names or contact details, but this design still needs review for each clinic. Patients do not have accounts in the current system: joining requires a name and phone number each visit, and a token is needed to look up personal status. Clinics are provisioned by a platform administrator; clinic owners cannot self-register.

API protections currently include HTTP security headers, `no-store` responses for API data, exact-origin CORS checks, production HTTPS/secret validation, HS256-only signed sessions, and per-IP throttling (10 sign-in attempts, 10 invitation requests, 60 public clinic-list requests and 300 queue joins per 15 minutes, and five clinic setup requests per hour). The default rate-limit store is in-memory and is not shared across instances; it is not sufficient for a multi-instance deployment.

Password creation requires at least 15 characters and is limited to 72 UTF-8 bytes because the current bcrypt implementation does not safely support longer input. Do not treat this as a replacement for MFA.

## Local development

Use Node.js 22 LTS. MongoDB must support transactions (for example, an Atlas replica set). A standalone local MongoDB server is not sufficient for the clinic/invitation transactions.

1. Copy `server/.env.example` to `server/.env` and set `MONGO_URI` and a long random `JWT_SECRET`.
2. From PowerShell, start the API:

   ```powershell
   cd server
   npm ci
   npm run dev
   ```

   The API listens on `http://localhost:5000`.

3. In a separate PowerShell window, configure and start the client:

   ```powershell
   cd client
   Copy-Item .env.example .env
   npm ci
   npm run dev
   ```

   The client listens on `http://localhost:5173`.

### Existing project data

The migration assumes every record in the old, non-tenant database belongs to **one** clinic. Back up the database first and verify that assumption. Then set `LEGACY_CLINIC_NAME` in `server/.env` and run this exactly once before starting the new API:

```powershell
cd server
npm run migrate:legacy
```

The migration is transactional and stops if legacy token/email conflicts are detected. Resolve reported conflicts and rerun only after verifying the database state. Do not run this against a multi-clinic database.

### First platform administrator

Set `PLATFORM_ADMIN_NAME`, `PLATFORM_ADMIN_EMAIL`, and `PLATFORM_ADMIN_PASSWORD` temporarily in `server/.env`. Use a unique password with at least 15 characters. Then run:

```powershell
cd server
npm run seed:platform-admin
```

This creates one platform administrator and does not expose a public administrator-signup endpoint. Remove the bootstrap password from the environment after creation.

## Online hosting setup

The intended online topology is a static React site plus a Node API and managed MongoDB deployment. The API and database are centrally hosted; clinic records are logically separated by server-enforced clinic IDs. This is **not** clinic-local storage and does not work offline.

For production cookie behavior, serve the client and proxied `/api` requests from the Vercel origin, with HTTPS. The browser therefore sees same-origin requests while Vercel forwards `/api/*` to Render. Configure:

- API `MONGO_URI`: managed database connection string
- API `JWT_SECRET`: long random secret stored only in the hosting provider’s secret manager
- API `CLIENT_ORIGIN`: exact frontend origin(s), comma-separated if needed
- API `CLIENT_URL`: canonical frontend origin used in invitation links
- Client `VITE_API_URL`: unset in production; set only to `http://localhost:5000/api` for local development
- API `NODE_ENV=production`

Do not use the example local values in production. Set `CLIENT_URL` to an HTTPS URL whose origin is listed in `CLIENT_ORIGIN`; production startup rejects weak example secrets and non-HTTPS origins. The production frontend uses same-origin `/api` requests; Vercel rewrites `/api/*` to the Render API before the SPA fallback. Set `TRUST_PROXY_HOPS=1` only for this Render-hosted proxy topology. The server must not read a forwarded IP unless its configured proxy chain overwrites and normalizes the forwarding headers; untrusted `X-Forwarded-*` values are not used without the trusted proxy configuration.

### Render backend

1. Create a Render Web Service from this repository and set the root directory to `server`.
2. Use `npm ci` as the build command and `npm start` as the start command.
3. Set `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, `CLIENT_ORIGIN`, and `CLIENT_URL`.
4. Set `TRUST_PROXY_HOPS=1` for Render's reverse proxy.
5. Use the Atlas replica-set connection string. The API health endpoints are `/health/live` and `/health/ready`.
6. Configure Render's health check to use `/health/live`.

### Vercel frontend

1. Import the repository as a Vercel project and set the root directory to `client`.
2. Keep the Vite build command and publish directory defaults (`npm run build`, `dist`).
3. Keep `VITE_API_URL` unset in production. The application uses same-origin `/api`, and `client/vercel.json` rewrites that path to `https://mediq-api.onrender.com/api/:match*`.
4. The included `client/vercel.json` rewrites client routes to `index.html`.

### Cookie and CORS requirement

The deployed frontend and API use the same Vercel origin for browser requests. This application sets the production auth cookie with `HttpOnly`, `Secure`, and `SameSite=Lax`. State-changing `/api` requests from staff dashboards require an allowed exact `Origin`; cross-site `Sec-Fetch-Site` requests are rejected. Configure:

- `CLIENT_ORIGIN` to the exact Vercel origin, for example `https://mediq.vercel.app`
- `CLIENT_URL` to the same canonical frontend HTTPS origin
- `VITE_API_URL` only for local development; leave it unset in production

Do not add paths or trailing slashes to `CLIENT_ORIGIN`, and do not use wildcard origins. Both Render and Vercel endpoints must use HTTPS in production.

### Deployment dashboard settings

In the Vercel project dashboard:

- Set the Root Directory to `client`.
- Set the Build Command to `npm run build`.
- Set the Output Directory to `dist`.
- Add no production `VITE_API_URL`; same-origin `/api` is intentional.
- Disable Git-connected automatic production deployments. The deploy workflow in this repository performs the production deployment through `vercel deploy --prebuilt`.
- Keep the GitHub repository connected only if the project settings also disable production auto-deploy; use preview deployments as desired.

In the Render dashboard/service:

- Set the service name or custom hostname to match the rewrite target. The included configuration uses `mediq-api.onrender.com`.
- Set the Root Directory to `server`.
- Set the Build Command to `npm ci`.
- Set the Start Command to `npm start`.
- Set `TRUST_PROXY_HOPS=1`.
- Disable Render automatic deploys from Git. Trigger deploys only through `RENDER_DEPLOY_HOOK_URL` after GitHub CI succeeds.
- Set the Health Check Path to `/health/live`.

### GitHub deployment gating

The CI workflow runs for pushes and pull requests. `.github/workflows/deploy.yml` runs only after a successful `CI` workflow result on `main`. Configure these GitHub Actions secrets:

- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`
- `RENDER_DEPLOY_HOOK_URL`

The client polls queue endpoints every five seconds; Socket.IO is not used. The deploy workflow will deploy the Vercel frontend and trigger the Render backend deploy hook only after a successful `CI` workflow result on `main`. It does not run for pull requests or unvalidated branches. Provider auto-deploy settings must be disabled separately in the Vercel and Render dashboards.

The API exposes `/health/live` and `/health/ready` for deployment health checks. CI runs on GitHub Actions for pull requests and pushes to `main`, and checks server unit and integration tests, client unit and E2E tests, lint/build, and npm dependency advisories.

## API summary

| Method | Route | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/login` | Public | Sign in |
| GET | `/api/auth/me` | Authenticated | Restore current session |
| POST | `/api/auth/logout` | Authenticated | Clear session cookie |
| GET / POST | `/api/platform/clinics` | Platform admin | List clinics / create clinic and clinic-admin invitation |
| GET | `/api/platform/clinic-requests` | Platform admin | List pending clinic setup requests |
| POST | `/api/platform/clinic-requests/:id/approve` | Platform admin | Approve a request and create clinic plus one-time admin invitation |
| DELETE | `/api/platform/clinic-requests/:id` | Platform admin | Dismiss a pending setup request |
| GET | `/api/admin/staff` | Clinic admin | List clinic staff and open invitations |
| POST | `/api/admin/staff` | Clinic admin | Create a doctor/receptionist invitation |
| PATCH | `/api/admin/staff/:id/active` | Clinic admin | Activate or deactivate a clinic doctor/receptionist |
| DELETE | `/api/admin/staff/invitations/:id` | Clinic admin | Revoke an open staff invitation |
| GET | `/api/clinics/:slug` | Public | Read public clinic name/code |
| GET | `/api/clinics/public` | Public | List active clinic names and codes for the join form (rate-limited) |
| POST | `/api/clinics/requests` | Public | Request clinic setup for platform review (does not grant access) |
| POST | `/api/clinics/:slug/queue` | Public | Join a clinic queue |
| GET | `/api/clinics/:slug/queue` | Public | Read public tokens/status only |
| GET | `/api/clinics/:slug/queue/:token` | Public | Read a token’s status and people ahead |
| GET | `/api/queue/staff` | Clinic staff | Read current clinic patient details |
| GET / POST / DELETE | `/api/queue/break` | Doctor | Read, start, or end the authenticated doctor's break |
| POST | `/api/queue/walk-in` | Clinic staff | Add a walk-in patient |
| POST | `/api/queue/next` | Doctor | Atomically call the next waiting patient and end that doctor's break |
| PATCH | `/api/queue/:id/status` | Clinic staff | Doctors manage consultation status; reception can cancel a waiting token |
| GET / POST | `/api/auth/invitations/:token` and `/accept` | Public token | Verify and accept one-time invitation |
| GET | `/health/live` and `/health/ready` | Public | Liveness and database readiness checks |

## Checks

After installing dependencies with `npm ci` in both `client` and `server`, run:

```powershell
npm run check
npm --prefix server run test:vitest
npm --prefix client run test:e2e
```

`npm run check` runs 34 server tests, 9 React Testing Library tests, client lint, and the client production build. `server run test:vitest` runs the mongodb-memory-server replica-set integration suite, including concurrent token generation and authorization boundaries. `client run test:e2e` runs the Chromium Playwright queue-flow tests.

GitHub Actions also runs npm dependency audits. For security guidance, see the [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) and [OWASP REST Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html). These are engineering references, not a legal compliance determination.
