# Phase 8 production-readiness audit

**Audit date:** 2026-12-05 (Africa/Douala)
**Scope:** Repository, application routes, Prisma schema/migrations, auth and permission code, environment examples, Docker configuration, reports, dependencies and tests. This is a code/configuration review, not a live penetration test or production database audit.

## Readiness summary

**Not ready for production deployment.** The repository contains useful foundations for Phases 1–3 and 6, but Phases 4 and 5 are not implemented and Phase 7 was absent at the initial audit. The changes described in the remediation update add a limited portion of Phase 7. Prior reports were checked against routes and schema; the reports accurately identify several limitations but cannot establish database/runtime correctness because migrations have not been applied and database-backed workflows have not been exercised.

## Initial findings (before remediation)

| Priority | Finding | Evidence / impact |
|---|---|---|
| Critical | No production database verification | Three migrations exist, but reports state they have not been applied. Runtime constraints, existing-data upgrades, backups and restore are unverified. |
| Critical | Commercial source workflows are absent | No Phase 4/5 sales invoice, customer payment, delivery, public enquiry submission, CMS or media routes exist. Financial revenue, receivables and COGS cannot be verified. |
| High | Privileged setup and recovery gaps | Auth docs state forced initial password change is not enforced across all protected routes; password recovery and MFA are absent. Admin bootstrap is environment-driven and no production initialization runbook exists. |
| High | Login throttling and retention | At audit time auth used `x-forwarded-for`; this was corrected to a hashed normalized-email failure key with a PostgreSQL transaction advisory lock. Attempt-record retention is still absent. |
| High | No CSP, durable monitoring, or operational alerting | Security headers omit Content-Security-Policy; no persistent job runner, central health/monitoring UI, production log strategy, or alert destination exists. |
| High | Phase 7 operations are absent | No notification/automation/approval-center/search/template/scheduled-job routes or corresponding schema are present. Existing follow-up tasks are manual CRM records only. |
| High | Financial and stock integrity only partially verifiable | Decimal and serializable/idempotent paths exist, but no isolated PostgreSQL integration/concurrency tests or reconciliation of balances against production data exists. Phase 4 accounting events are absent. |
| Medium | Test coverage is insufficient for release | Existing tests cover utility calculations and a public-page smoke test; no database-backed RBAC, auth, procurement, approval, audit, browser admin, accessibility, load, or recovery tests. |
| Medium | Environment configuration is incomplete | `.env.example` has local DB/auth/admin bootstrap values only; no production example, scheduler secret, monitoring, email, storage, backup or deployment configuration. `env.ts` parses eagerly and accepts local-style settings in production. |
| Medium | Development compose contains a fixed local credential | `odem_dev_only` is isolated to Docker Compose and documented as development-only; it must never be reused outside local development. |
| Medium | Accessibility, responsive, localization and performance are not measured | English/French routes exist, but the requested WCAG, viewport, Core Web Vitals, representative data and workload measurements are absent. |
| Low | Some API handlers return generic errors inconsistently | Shared `apiError` sanitizes unknown errors, but several routes bypass it or map local errors independently; response consistency needs a route-wide review. |

## Existing controls verified in code

- Argon2 password hashing; no public registration; inactive-account rejection; eight-hour JWT sessions with database-backed session-version invalidation.
- Server-side permission helper and object-level assignment checks in selected CRM routes.
- Global security headers for MIME sniffing, framing, referrer behavior and browser permissions; `poweredByHeader` disabled.
- Prisma parameterized access; Decimal finance values; selected serializable transactions and idempotency protections.
- `.env` excluded from Git; migrations are separate historical files; no production deployment action or database reset was performed.

## Scope and release blockers

Phase 8 should be treated as production preparation only. Do not deploy until the target database/provider, domain, email/storage providers, backup owner, incident contact, legal/accounting policy, and an authorized staging environment are supplied and verified. Deployment, external messaging, production migrations, secret rotation, and live penetration testing require those real environments and credentials.

## Remediation update

The code changes following this audit now enforce forced password rotation through the central permission query, use a privacy-preserving login failure key with concurrency serialization, validate production HTTPS/secret configuration, add the baseline CSP and CI workflow, and implement the limited Phase 7 notification/job/search/health foundations. The CSP still permits inline scripts and is not a strict nonce policy. Database, browser, dependency, accessibility, load, backup/restore and deployment findings remain open until verified in authorized staging.
