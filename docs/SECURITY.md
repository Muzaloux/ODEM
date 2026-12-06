# Security

Implemented controls include Argon2id password hashing, no public registration, active account checks, generic authentication errors, failed-login throttling by normalized hashed email under a PostgreSQL advisory lock, short-lived JWT sessions with database-backed version checks, server-side admin session gates, permission enforcement, selected record-level authorization, secure JSON validation, non-leaking API errors, audit records, and browser security headers including a baseline CSP.

A temporary-password user is denied all permissions until changing the password. Production runtime configuration requires a non-placeholder `AUTH_SECRET`, matching HTTPS `APP_URL` and Auth.js `AUTH_URL`, PostgreSQL `DATABASE_URL`, and a unique `SCHEDULER_TOKEN`. Do not commit secrets. The CI values are test-only.

Remaining release work: MFA and password recovery; broad route-by-route object authorization and CSRF review; strict nonce-based CSP; distributed edge rate limiting and attempt-record retention; secrets manager configuration; dependency vulnerability remediation; file-upload/storage controls; independent penetration testing; and production log/PII retention policy. The CSP currently permits inline scripts to preserve this app's current static Next.js rendering and should be tightened with a nonce strategy after evaluating the rendering/performance tradeoff.
