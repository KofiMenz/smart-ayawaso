# Getting Started

## Requirements

- Node.js 20 LTS or newer
- npm
- Docker Desktop (for local PostgreSQL)
- Expo Go (for mobile testing)

## 1. Start the database

From the repository root:

```bash
docker compose -f infra/docker-compose.yml up -d
```

This starts PostgreSQL 16 with the `smart_ayawaso` database on port `5432`.

## 2. Configure the API

```bash
cd apps/api
cp .env.example .env
npm install
```

Edit `apps/api/.env` and set:

- `DATABASE_URL` — matches the docker-compose credentials
- `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` — long random strings (64+ hex chars recommended)
- `PORT` — default `4000` (change if the port is already in use)
- `CORS_ORIGIN` — the web app origin, e.g. `http://localhost:3000`

Never commit `.env` — it is gitignored.

## 3. Apply the database schema

```bash
cd apps/api
npx prisma migrate dev --name initial
```

## 4. Start the API

```bash
npm run dev
```

The API listens on `http://localhost:4000` and exposes `GET /health`.

## 5. Start the web dashboard

```bash
cd apps/web
npm install
npm run dev
```

Opens on `http://localhost:3000`.

## 6. Run the mobile demo

```bash
cd apps/mobile-demo
npm install
npx expo start
```

Scan the QR code with Expo Go on Android, or press `w` for the web preview (the demo includes react-native-web support).

## Project layout

| Path | Description |
| ---- | ----------- |
| `apps/web` | Next.js 15 municipal web command centre |
| `apps/mobile` | Expo starter shell (SDK 54) |
| `apps/mobile-demo` | Full interactive seven-module demo (Expo SDK 58) |
| `apps/api` | Express REST API with JWT auth and role checks |
| `infra` | Docker Compose for local PostgreSQL |
| `docs` | This documentation site source |

## Demo limitations

The mobile demo is a local interactive prototype: sample figures are illustrative, stored in memory, and reset on restart. It does not process real payments or connect to ACMA systems. See the [production readiness notes](../README.md#important-production-work-still-required) in the README before any real deployment.
