# Medi-Q client

The client is a React and Vite application. Setup, API configuration, privacy limits, and deployment guidance are in the [repository README](../README.md).

## Local development

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

The development server runs at `http://localhost:5173`. Start the API separately from `server`; the client uses `http://localhost:5000/api` in development unless `VITE_API_URL` is set.

## Main routes

- `/` — patient queue actions and clinic onboarding
- `/join` — join a queue or view the public live queue
- `/clinic-setup` — submit a clinic request for administrator review
- `/waiting` — public token board and optional personal token status
- `/login` — staff sign-in; staff dashboards require an authorized account

Patients do not create accounts. The public queue displays tokens and status, not patient names or phone numbers.

## Checks

Run `npm run lint` and `npm run build` in this directory, or run the full project check from the repository root with `npm run check`.
