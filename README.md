# SMART AYAWASO – Production Starter (Web + Mobile + API)

Prepared for the SMART AYAWASO municipal digital transformation concept.
Brand direction: deep navy, gold, white and light grey.
Implementation partner concept: MindsEYE Cr8tive Ltd.

## What this package is
A production-oriented **starter foundation**, not a finished or approved live municipal system. It contains:
- Next.js web command-centre starter
- Expo / React Native mobile starter
- Express API with JWT authentication and role checks
- Prisma/PostgreSQL data model
- Docker Compose for local PostgreSQL
- Audit-log model and API patterns
- Environment templates

The web, mobile and API are separate applications in this monorepo. The current demo's eight modules are represented in the navigation and initial screens.

## Requirements
- Node.js 20 LTS or newer
- npm
- Docker Desktop (recommended for local PostgreSQL)
- Expo Go for mobile testing

## Project layout
- `apps/web` – Next.js municipal web portal
- `apps/mobile` – Expo mobile app
- `apps/api` – Express REST API
- `infra` – local database setup

## Local setup
1. Copy `.env.example` to `apps/api/.env` and set strong unique secrets.
2. Start PostgreSQL: `docker compose -f infra/docker-compose.yml up -d`
3. In `apps/api`: `npm install`
4. Generate Prisma client: `npx prisma generate`
5. Apply schema: `npx prisma migrate dev --name initial`
6. Start API: `npm run dev`
7. In `apps/web`: `npm install && npm run dev`
8. In `apps/mobile`: `npm install && npx expo start`

Set `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `CORS_ORIGIN` in the API environment. Do not commit `.env` files.

## Important production work still required
This starter is not ready to process real money or sensitive municipal data. Before production:
- Complete security review, penetration testing, dependency scanning and threat modelling.
- Implement refresh-token rotation/revocation, MFA for privileged roles, password reset and account lifecycle.
- Add request validation, rate limiting, CSRF strategy for browser sessions, secure headers, secrets management and monitoring.
- Add comprehensive tests, CI/CD, backups, disaster recovery and incident response.
- Configure HTTPS, domain, hosting region, data residency and retention with ACMA.
- Confirm Data Protection Act, 2012 (Act 843) obligations, controller/processor roles, privacy notices and lawful basis.
- Confirm ACMA procurement approvals, software ownership, source-code escrow/hand-over and support SLAs.
- Integrate only with ACMA-approved payment services and existing authorised revenue systems (including assessment of dLRev/REMOS). Do not duplicate or bypass approved collection controls.
- Implement payment webhooks with signature verification, idempotency, reconciliation and settlement checks before enabling real transactions.
- Add GPS/location permissions and offline sync only after privacy and field-work requirements are approved.

## Demo data and payments
No live ACMA database, payment gateway, dLRev/REMOS, SMS provider, email provider or map service is connected. Never use the starter's sample content as official records. Any receipt generated in a test environment must be visibly labelled TEST / NOT VALID.

## Suggested roles
`SUPER_ADMIN`, `ASSEMBLY_ADMIN`, `FINANCE`, `REVENUE_OFFICER`, `FIELD_OFFICER`, `SANITATION_OFFICER`, `ASSEMBLY_MEMBER`, `CITIZEN`.

Role permissions must be reviewed and formally approved by ACMA before deployment.

## Documentation

- [Getting started](docs/getting-started.html) — local setup for web, mobile and API
- [Web dashboard](docs/web-dashboard.html) — `apps/web` (Next.js)
- [Mobile apps](docs/mobile-apps.html) — `apps/mobile` starter + `apps/mobile-demo` seven-module demo
- [Backend API](docs/api-backend.html) — `apps/api` endpoints, auth and roles
- [Data & infrastructure](docs/data-and-infrastructure.html) — Prisma schema, Docker Postgres

## Memory notes

- [Memory index](MEMORY.md)
- [SMART AYAWASO workspace notes](smart-ayawaso-workspace.md)
