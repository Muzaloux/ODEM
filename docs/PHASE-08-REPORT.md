# Phase 8 report — production preparation

## Delivered

- Created the pre-change audit at `PHASE-08-PRODUCTION-READINESS-AUDIT.md` with severity-ranked blockers based on repository evidence.
- Required production `APP_URL` and Auth.js `AUTH_URL` to match an explicit HTTPS origin and required a unique production scheduler token and non-placeholder authentication secret. Local build-time validation remains usable.
- Removed trust in client-provided `X-Forwarded-For` from login throttling. Failed attempts are counted per normalized, SHA-256-hashed email key under a PostgreSQL advisory lock; successful attempts no longer contribute to lockout. Failure audit events omit the email address.
- Enforced temporary-password change at protected API authorization boundaries and handled invalid JSON/same-password attempts in the password-change endpoint.
- Added a Content Security Policy and strengthened existing browser security headers.
- Removed unused direct dependencies and updated vulnerable PostCSS/Tailwind transitive packages; `npm audit` reports zero vulnerabilities at completion.
- Added a read-only GitHub Actions workflow for dependency audit, Prisma generation, typecheck, lint, unit tests, the public Playwright smoke test and production build.
- Documented current deployment, scheduler, integrations and database limitations.

## Validation

Automated checks passed locally after a clean install: `npm ci`, typecheck, lint, 15 unit tests, the bilingual public Playwright smoke test, Prisma validation, full `npm audit` (0 vulnerabilities), and production build. These checks do not validate live PostgreSQL behavior, CSP browser compatibility, cross-browser accessibility, performance under load, backup/restore, or production infrastructure.

## Release status: blocked on external readiness

Do not deploy from this report alone. Phases 4 and 5 now have working foundations but still lack important workflows; Phase 7 is partial. Existing migrations have not been applied or upgrade-tested. There is no authorized staging database, selected production host/domain, verified backup/restore process, legal/accounting sign-off, email/storage integration, incident contact, production smoke test or user acceptance result. The current CSP allows inline scripts for Next.js compatibility and should be tightened with a nonce-based policy after a rendering/performance decision. Production deployment, data import, secret rotation and live security testing were not performed.
