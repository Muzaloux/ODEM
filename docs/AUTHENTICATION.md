# Authentication

Auth.js Credentials provider accepts email and password only; there is no public registration. Passwords use Argon2id. Inactive users cannot sign in. Failures are recorded without email/password material and throttled to ten failed attempts per normalized email per rolling 15-minute window. The email key is SHA-256 hashed; a PostgreSQL advisory lock serializes concurrent attempts. Successful attempts do not count toward the failure threshold. Session cookies are limited to eight hours, and session-version checks revoke JWTs after password reset, password change or deactivation. Authorization checks current user activity and denies all permissions while a temporary password change is required.

Password changes require the current password and a new password of at least 14 characters; the new password must differ from the current one. Admin pages and protected APIs require password rotation before business access.

There is no public registration, password recovery, MFA or employee session-management UI. Rate limiting is database-local and does not replace edge-level abuse protection. Configure the production proxy to avoid exposing the login endpoint directly and monitor abuse without logging credentials or submitted email addresses.
