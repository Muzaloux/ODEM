# Production preparation runbook

## Before staging

- Select a production PostgreSQL database and deploy target; set a dedicated staging database, matching HTTPS `APP_URL` and `AUTH_URL`, unique `AUTH_SECRET` (generate at least 32 random bytes), and unique `SCHEDULER_TOKEN` in Netlify project settings. Netlify Database provides `NETLIFY_DB_URL` when provisioned.
- Remove bootstrap credentials after creating the initial administrator. Never use the local Compose password outside development.
- Review migrations from Phase 1 through Phase 7 against the target's current Prisma migration history. Take a provider snapshot and confirm point-in-time restore is enabled before applying schema changes.
- In the staging release job, apply reviewed migrations with `npm run db:migrate:deploy`; do not run `migrate dev`, `db push`, or reset commands against staging/production. Run seed/bootstrap only with an approved, reviewed one-time procedure.
- The checked-in `netlify.toml` configures an hourly Netlify Scheduled Function. It invokes the protected Next.js route using `SCHEDULER_TOKEN`. Verify one success, duplicate call, unauthorized call, and a failed-run retry in staging.
- Configure external uptime, error monitoring and database alerts. No provider is configured by this repository.

## Release and recovery

- Run CI and staging smoke tests, including admin login, forced password change, representative permission denials, inventory receive/dispatch, purchase receipt, finance approval and bilingual public routes. These require a migrated isolated database.
- Deploy the application only after business owner, accountant, and security review. Verify HTTPS, headers, DNS, database connectivity, scheduled execution and backup timestamps.
- For an application-only incident, roll back the application artifact if it remains compatible with the additive schema. There are no down migrations; repair schema issues with a reviewed forward migration.
- For suspected data corruption, stop writes, preserve logs, take a forensic snapshot, and restore to a separate recovery database using the provider's documented point-in-time recovery. Reconcile inventory and ledgers before reconnecting users. This repository has not tested backup restore.

## Incident response

Record an incident owner and contact list before production. On suspected credential exposure, revoke affected accounts/sessions and rotate secrets in the hosting secret store. On financial or stock discrepancy, stop affected posting workflows and preserve immutable source records; do not edit history to force reconciliation. No live incident or restore exercise has been performed.
