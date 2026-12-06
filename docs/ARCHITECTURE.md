# Architecture

The application uses Next.js App Router with locale-prefixed routes (`en`, `fr`). Server components handle database-backed views; client components are limited to interactive forms. Domain validation and services live under `src/features`; route handlers under `src/app/api` enforce permissions and selected record-level access. The fixed scheduled follow-up reminder is invoked by an authenticated cron route and records durable execution state.

`src/auth.ts` owns credential verification/session callbacks. `src/lib/permissions.ts` provides centralized server-side permission checks. `src/lib/audit.ts` is the shared audit entry point. Prisma access is in `src/lib/prisma.ts`.

Prisma 7 uses `prisma.config.ts` and the PostgreSQL driver adapter. Money uses PostgreSQL `Decimal`; finance balances are calculated from immutable transaction records. CRM and finance schema additions are additive migrations. Public locale routes are separated from locale-scoped admin and login routes.

Sales documents use a shared commercial-document record with immutable JSON snapshots plus explicit monetary totals, annual per-type sequences, status events and customer-account entries. Quotes can be accepted into sales orders; invoices debit AR only when issued; receipts credit AR and post an incoming financial transaction only when confirmed. Deliveries call the central inventory movement service, so on-hand quantities change at dispatch. The public website reads only published catalogue records and routes enquiry submissions to an explicit staff conversion workflow.
