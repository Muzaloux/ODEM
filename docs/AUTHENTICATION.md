# Authentication

Supabase Auth handles employee and customer email/password authentication. ODEM links each Supabase identity to an application user and checks account activity, employee roles, or approved customer-portal status before creating an ODEM session. Employee access is available at `/{locale}/admin/login`; customer access is at `/{locale}/login`.

Password changes require the current password and a new password of at least 14 characters. Public recovery starts at `/{locale}/forgot-password`. Supabase sends the recovery email to the localized callback `/{locale}/auth/callback`, which exchanges the one-time PKCE code and continues to `/{locale}/reset-password`. The recovery page updates the password in Supabase Auth and signs the user out after success.

Configure Supabase Authentication → URL Configuration with the app's localhost and deployed callback URLs, for example `http://localhost:3000/en/auth/callback`, `http://localhost:3000/fr/auth/callback`, and the equivalent paths on the deployed origin. Keep the password-reset email template's confirmation link so Supabase can apply the `redirectTo` value supplied by the app. The callback accepts only the local reset-password route.

MFA and distributed edge-level abuse protection are not implemented. Do not log credentials, recovery tokens, or submitted email addresses.
