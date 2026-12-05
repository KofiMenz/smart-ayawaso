# Data & Infrastructure

## Database schema (`apps/api/prisma/schema.prisma`)

PostgreSQL via Prisma. Core models:

- **User** — accounts with `role` (8-role enum) and `passwordHash`
- **Business** — registered businesses with `businessNo`, category, area, status
- **RevenueTransaction** — revenue records with unique `reference` and `PaymentStatus` (`INITIATED/PENDING/PAID/FAILED/REVERSED`)
- **CommunityIssue** — issue reports (`RecordStatus`: `ACTIVE/PENDING/INACTIVE/RESOLVED/OPEN/ASSIGNED/CLOSED`)
- **AuditLog** — audit trail attached to users

Migrations live in `apps/api/prisma/migrations/` — the initial migration `20261205072838_initial` is committed, so `npx prisma migrate deploy` reproduces the schema on a fresh database.

## Local infrastructure (`infra/docker-compose.yml`)

Single service: `postgres:16` container named `smart-ayawaso-postgres`, database `smart_ayawaso`, user `ayawaso_app`, port `5432`, with a named volume `infra_ayawaso_pgdata` for persistence.

```bash
docker compose -f infra/docker-compose.yml up -d   # start
docker compose -f infra/docker-compose.yml down    # stop
docker compose -f infra/docker-compose.yml down -v # stop + delete data
```

## Security notes

- `.env` files are gitignored; only `.env.example` (placeholders) is committed
- JWT secrets must be long random values — never reuse the example placeholders
- helmet, CORS allow-list, rate limiting (300 req / 15 min) and zod validation are enabled in the API
- No live payment, SMS, email or mapping integrations exist yet — see the README's production-readiness checklist
