# ODEM Business Suite

ODEM is a bilingual business-suite foundation for ETS ODEM in Douala. It includes catalogue/inventory, CRM/suppliers, procurement/finance, sales documents and receivables, a public corporate website, a private B2B customer portal, and employee administration. It is not a complete ERP or production-ready release. See the phase reports and the [customer portal implementation report](docs/CUSTOMER-PORTAL-IMPLEMENTATION.md) for implemented scope and remaining work.

See [the roadmap](docs/ROADMAP.md), phase reports, and the [production-readiness audit](docs/PHASE-08-PRODUCTION-READINESS-AUDIT.md) for verified scope and outstanding release gates.

## Stack

Next.js App Router, React, TypeScript, Tailwind CSS 4, Auth.js credentials, Prisma 7, PostgreSQL, Argon2id, Zod, next-intl, Vitest and Playwright. Node.js 24 and npm are used locally.

## Database setup

The app uses Prisma with PostgreSQL and can connect to Supabase Postgres. Follow [the Supabase setup guide](docs/SUPABASE-SETUP.md) for runtime and migration connection URLs. Docker Compose remains available for local development.

## Local setup

1. Install Node.js 24 and Docker.
2. Run `npm ci`.
3. Copy `.env.example` to `.env`; set a random `AUTH_SECRET` of at least 32 characters. Set `ADMIN_EMAIL` and `ADMIN_INITIAL_PASSWORD` together only if bootstrapping the first administrator.
4. Start the local database with `docker compose up -d`.
5. Apply local migrations with `npm run db:migrate`.
6. Seed roles and defaults with `npm run db:seed`.
7. Run `npm run admin:bootstrap` if bootstrap credentials are configured.
8. Start `npm run dev` and open `http://localhost:3000/en`.

For reviewed staging/production upgrades use `npm run db:migrate:deploy` after a verified database backup. Never use migrate reset or schema push on production. Migrations have not been applied or runtime-verified against a database from this workspace.

## Commands

- `npm run typecheck`
- `npm run lint`
- `npm test`
- `npm run test:e2e`
- `npm run build`
- `npm run db:migrate:deploy`
- `npm run db:seed`
- `npm run admin:bootstrap`

## Operational foundations

- Authentication uses Argon2id, short-lived JWT sessions, account/session-version checks, failed-login throttling and required temporary-password rotation.
- Permissions are checked on the server; selected CRM records are also restricted by assignment.
- Financial values use PostgreSQL Decimal and the financial-account balance is derived from ledger transactions.
- Phase 7 currently includes private in-app follow-up reminders, bounded permission-aware search and basic system health. `netlify.toml` defines an hourly Netlify scheduled function; set a unique `SCHEDULER_TOKEN` in Netlify project settings before production.
- The GitHub Actions workflow runs dependency audit, Prisma generation, type/lint/unit checks, public browser smoke tests and a production build.

## Production status

No database migrations, seed data, production deployment, storage/email integration, backup restore, or live security test was performed. Phase 8 is production preparation, not deployment approval. Review [PHASE-08-REPORT.md](docs/PHASE-08-REPORT.md) and [PRODUCTION-RUNBOOK.md](docs/PRODUCTION-RUNBOOK.md) before selecting a staging or production environment.
