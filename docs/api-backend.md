# Backend API (`apps/api`)

Express + TypeScript REST API with Prisma/PostgreSQL, JWT authentication and role-based access control.

## Stack

- Express 4, `tsx` dev runner, TypeScript (ESM)
- Prisma 6 + PostgreSQL 16
- `bcryptjs` password hashing, `jsonwebtoken` access/refresh tokens, `zod` validation, `helmet`, `cors`, `express-rate-limit`

## Endpoints

| Method | Path | Auth | Description |
| ------ | ---- | ---- | ----------- |
| GET | `/health` | — | Health check (`{"ok":true,"service":"SMART AYAWASO API","mode":"starter"}`) |
| POST | `/auth/register` | — | Register a user |
| POST | `/auth/login` | — | Login, returns JWT pair |
| GET | `/businesses` | yes | List businesses |
| POST | `/businesses` | admin/finance/revenue | Create business |
| GET | `/issues` | yes | List community issues (latest 100) |
| POST | `/issues` | yes | Create issue report |
| GET | `/revenue/transactions` | finance/admin | List revenue transactions |
| POST | `/revenue/transactions` | finance/admin | Record revenue transaction |

Source: `apps/api/src/server.ts`.

## Roles

`SUPER_ADMIN`, `ASSEMBLY_ADMIN`, `FINANCE`, `REVENUE_OFFICER`, `FIELD_OFFICER`, `SANITATION_OFFICER`, `ASSEMBLY_MEMBER`, `CITIZEN` — enforced via the `allow(...)` middleware and the Prisma `Role` enum.

## Commands

```bash
npm run dev              # tsx watch
npm run build            # tsc
npm start                # node dist/server.js
npm run prisma:generate  # regenerate Prisma client
npm run prisma:migrate   # prisma migrate dev
```

## Environment

See `apps/api/.env.example`. Required: `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `PORT`, `CORS_ORIGIN`, `NODE_ENV`.
