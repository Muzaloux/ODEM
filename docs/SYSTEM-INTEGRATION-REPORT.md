# System integration report

Audit date: 2026-12-06

## Verified

- Prisma 7.10.1 schema: valid.
- Prisma Client 7.10.1 generation: passed.
- Database schema: `prisma migrate status` connected to the configured Supabase pooler and reported five migrations found and the schema up to date. The Supabase environment was not identified as development, staging, or production; no migration or seed write was run.
- TypeScript: `npm run typecheck` passed.
- ESLint: `npm run lint` passed.
- Unit tests: `npm test` passed, 5 files and 18 tests.
- Production build: `npm run build` passed with Next.js 16.5.0 and discovered page, API, robots, and sitemap routes.
- Production process: `npm run start` started, but page requests returned HTTP 500 due to the production URL guard rejecting the local HTTP `APP_URL`.

## Not verified or blocked

- Local PostgreSQL: Docker is installed, but its daemon is not running. No local database connection was available.
- Environment: `.env` points at a Supabase-hosted PostgreSQL pooler. Its deployment purpose is unknown, so it was not used for seeding, admin bootstrap, destructive tests, or business transactions.
- Database writes, seed idempotency, administrator authentication, role-permission behavior, empty/populated state behavior, workflow execution, and financial/inventory reconciliation were not tested.
- Browser tests did not complete; see [route verification](./ROUTE-VERIFICATION.md).
- Production runtime page rendering is currently blocked by the HTTP local `APP_URL` versus HTTPS production runtime check. Supply deployment-correct HTTPS `APP_URL` and matching `AUTH_URL` for a deployed runtime, or use a correctly isolated local development setup for local runtime verification.

## Current schema inventory

`prisma/schema.prisma` contains 94 Prisma models and 30 enums. The migration directory contains five migration directories. This confirms the current schema footprint, not completeness against all business requirements or reconciliation correctness.

## Safe next run

Start the local Docker service, confirm port 5432 is available, use the local PostgreSQL URL documented in `.env.example`, then run the documented migrations, foundational seed, and administrator bootstrap. Afterward, run browser tests against that isolated database. Never point demo seeding or destructive tests at an unidentified or production database.
