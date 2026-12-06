# Supabase PostgreSQL setup

This app connects to Supabase Postgres using Prisma 7 and `@prisma/adapter-pg`. It does not currently use Supabase Auth or the Supabase Data API; employee authentication and API permissions remain in Auth.js and the app. Supabase Storage can be integrated separately for the unfinished media-upload work.

## Connection settings

Create a Supabase project, choose a region near the app host, and copy the connection strings from **Project → Connect**. Do not guess the pooler host or username: the dashboard provides different values per connection mode. URL-encode reserved characters in the database password.

- `DATABASE_URL`: use the Supabase **Transaction pooler** string for serverless runtime traffic. Keep the supplied host, username and port (`6543`); include `pgbouncer=true` so Prisma disables prepared statements. Keep SSL enabled (`sslmode=require`). Runtime `pg` pool size defaults to one connection in production and can be overridden with `DATABASE_POOL_MAX`.
- `DIRECT_URL`: use the **Direct** connection for migration jobs where the environment supports its IP version, or the **Session pooler** string on port `5432` when direct IPv6 is unavailable. Prisma CLI commands use this URL. It falls back to `DATABASE_URL` only when unset, which is convenient for the local Docker database but not recommended for Supabase migrations.

Set these values in local `.env` and the deployment secret store. Do not commit connection URLs. Do not share database passwords in chat or issue text.

## Permissions and exposure

Keep database access server-side. The browser must not receive a database URL or service credential. This app's route handlers enforce its own user/role permissions. Do not enable RLS on its tables without adding and testing policies: Prisma currently connects with a shared server identity and does not pass the signed-in employee identity into PostgreSQL. If the Supabase Data API is not needed, disable it or ensure the `anon` and `authenticated` database roles have no access to these application tables.

For a production deployment, use a migration/owner role only in the migration job and a restricted runtime database role for `DATABASE_URL`. Grant that runtime role only the required schema/table/sequence privileges, including default privileges for tables created by future migrations. Do not run the app as the Supabase `postgres` superuser. Keep staging and production in separate Supabase projects or isolated databases.

## First database deployment

1. Configure `DATABASE_URL` and `DIRECT_URL` without committing them.
2. Review all pending migrations and the Supabase project's migration history. The repository migrations have not yet been applied to Supabase.
3. Run `npm run db:migrate:deploy` against a new staging project first. Do not use `migrate dev`, `migrate reset` or `db push` against staging or production.
4. Seed approved reference data and bootstrap the first administrator using a one-time controlled procedure. Remove bootstrap secrets afterward.
5. Verify database connectivity, login, permission denials, catalogue, enquiry submission, invoice/payment posting, delivery stock deduction and backup/restore before production.

Supabase's [Prisma guide](https://supabase.com/docs/guides/database/prisma) covers connection URLs and migration setup; its [connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres) explains when to use direct, session and transaction connections. Prisma's [PostgreSQL pooling guidance](https://www.prisma.io/docs/orm/v7/prisma-client/setup-and-configuration/databases-connections/connection-pool) explains adapter pool sizing.
