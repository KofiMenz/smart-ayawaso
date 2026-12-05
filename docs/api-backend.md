# Backend API (`apps/api`)

Express + TypeScript REST API with Prisma/PostgreSQL, JWT authentication and role-based access control. The API backs all seven SMART AYAWASO modules.

## Stack

- Express 4 (ESM), `tsx` dev runner, TypeScript
- Prisma 6 + PostgreSQL 16
- `bcryptjs` password hashing, `jsonwebtoken` access tokens (15 min), `zod` validation, `helmet`, `cors`, `express-rate-limit`
- Modular routes: `src/routes/{auth,core,revenue,community}.ts`, shared auth helpers in `src/auth.ts`

## Authentication

| Method | Path | Description |
| ------ | ---- | ----------- |
| POST | `/auth/register` | Public sign-up — always creates a `CITIZEN` account, starts **pending** (`active:false`) until an admin activates it |
| POST | `/auth/login` | Email + password → JWT access token |
| GET | `/auth/me` | Current user profile (incl. phone/area) |
| PATCH | `/users/me` | Update own profile — fullName, phone, area |
| POST | `/auth/change-password` | Change own password — verifies current, min 12 chars; audit-logged |
| GET | `/users` | List active users (SUPER_ADMIN/ASSEMBLY_ADMIN) |
| POST | `/users` | Provision accounts with any role (admin; admin roles only by admins); audit-logged |
| PATCH | `/users/:id` | Update user — name/phone/area/active/role (admin) |

## Core (`core.ts`)

| Method | Path | Access | Description |
| ------ | ---- | ------ | ----------- |
| GET/POST | `/businesses` | auth / staff | Directory list (search `?q=`) and create |
| PATCH | `/businesses/:id/status` | staff | Update registration status |
| GET | `/issues` | auth | List reports; filters `?status=`, `?assignee=`; includes assignments |
| POST | `/issues` | auth | Report issue — title, description, area, optional GPS + `photoUrl` |
| PATCH | `/issues/:id/status` | staff/officers | Change status (`OPEN/ASSIGNED/RESOLVED/CLOSED`) |
| POST | `/issues/:id/assign` | admin | Assign to a `FIELD_OFFICER` → sets `ASSIGNED`, writes `Assignment` + officer `Notification` (transactional) |
| GET | `/officers` | staff/officers | Field officers with open-task and unread-notification counts |
| GET | `/notifications` | auth | Current user's notifications |
| POST | `/notifications/:id/read`, `/notifications/read-all` | auth | Mark read |

## Revenue (`revenue.ts`)

| Method | Path | Access | Description |
| ------ | ---- | ------ | ----------- |
| GET/POST | `/accounts` | auth (own) / staff | Payer accounts (citizen/business) |
| GET/PATCH | `/accounts/:id` | owner or staff | Account detail with bills; update phone/email/area |
| GET/POST | `/bills` | auth / staff | Bills; `?accountId=`, `?status=`; scoped to own account for citizens/businesses |
| GET | `/bills/:ref` | owner or staff | Bill lookup by reference (pay flow) |
| POST | `/bills/:ref/pay` | owner or staff | **Simulated** mobile-money payment → marks bill `PAID`, creates `RevenueTransaction`, returns `simulated:true, valid:false` receipt. No real money moves. |
| GET/POST | `/revenue/transactions` | revenue staff | Transaction ledger (pending records only via POST) |

## Community (`community.ts`)

| Method | Path | Access | Description |
| ------ | ---- | ------ | ----------- |
| GET/POST | `/announcements` | auth / staff | Assembly announcements |
| GET | `/polls/active` | auth | Active poll with options, totals and caller's vote |
| POST | `/polls/:id/vote` | auth | Vote once per user (enforced by unique constraint) |
| GET/POST | `/feedback` | auth | Citizen feedback; POST sets author |
| GET/POST | `/pickup-requests` | auth (own) | Bulk waste pickup requests |
| PATCH | `/pickup-requests/:id/status` | staff | `REQUESTED/SCHEDULED/COMPLETED/CANCELLED` |
| GET | `/sanitation/schedule` | auth | Weekly collection schedule |
| PATCH | `/sanitation/schedule/:id` | staff | Toggle `Scheduled/In progress/Completed` |
| GET | `/audit-logs` | admin | Audit trail with actor info |

## Roles

`SUPER_ADMIN`, `ASSEMBLY_ADMIN`, `FINANCE`, `REVENUE_OFFICER`, `FIELD_OFFICER`, `SANITATION_OFFICER`, `ASSEMBLY_MEMBER`, `CITIZEN` — enforced by the `allow(...)` middleware and Prisma `Role` enum.

## Database

Models: `User`, `Business`, `RevenueTransaction`, `PayerAccount`, `Bill`, `CommunityIssue`, `Assignment`, `Notification`, `Announcement`, `Poll`/`PollOption`/`PollVote`, `Feedback`, `PickupRequest`, `SanitationSchedule`, `AuditLog`. See [Data & infrastructure](data-and-infrastructure.html) and `apps/api/prisma/schema.prisma`.

Migrations are committed under `apps/api/prisma/migrations/` — apply with `npx prisma migrate deploy`.

## Seed data

```bash
npx prisma db seed
```

Creates demo users (all password `DemoPassw0rd!2026`): `admin@`, `finance@`, `revenue@`, `citizen@` (Kofi Mensah), `business@` (Amina Foods), `officer1@`/`officer2@ayawaso.demo`, `sanitation@ayawaso.demo` — plus payer accounts `AYA-CIT-01842` / `AYA-BIZ-00482`, bills, businesses, issues, announcements, a poll and the sanitation schedule.

## Commands

```bash
npm run dev              # tsx watch
npm run build            # tsc
npm start                # node dist/server.js
npm run prisma:generate  # regenerate client
npm run prisma:migrate   # prisma migrate dev
npx prisma db seed       # demo data
```

## Environment

See `apps/api/.env.example`. Required: `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `PORT`, `CORS_ORIGIN`, `NODE_ENV`.

> Payments are simulated end-to-end and every receipt is marked `simulated:true, valid:false` (`TEST-` provider refs). No live payment gateway, dLRev/REMOS, SMS or email provider is connected.
