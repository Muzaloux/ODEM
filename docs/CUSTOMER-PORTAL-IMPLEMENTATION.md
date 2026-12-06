# Customer portal and admin workspace implementation

## Implemented

- Separated public pages, customer sign-in and the protected employee workspace. Staff sign in at `/[locale]/admin/login`; customers sign in at `/[locale]/login`.
- Added a three-step bilingual business registration flow. New users receive no employee role and enter a pending manual-review state.
- Added customer account and registration records, favourites and persistent quotation-basket models in an additive Prisma migration.
- Added permission-gated application review. Approval creates one authoritative CRM customer record without credit authorization or negotiated discounts; rejection requires an explanation. Both actions are audited and create in-app notifications.
- Added a customer workspace for catalogue search, customer-specific price resolution, favourites, quotation basket and quotation requests. Requests enter the existing enquiry workflow; submitting them does not issue a quotation, create an order or change stock.
- Added customer-owned views for quotations, orders, delivery notes, invoices, confirmed payments, account statements, notifications, company information and support requests. Document detail queries require both the document identifier and the signed-in customer's ID.
- Moved the supplied catalogue photographs out of the public directory. The authenticated media route checks customer approval or employee product permission. The production build traces those files into the route bundle.
- Added a permission-aware employee overview and grouped employee navigation while preserving existing administration URLs.
- Removed private product URLs from the public sitemap; legacy public catalogue URLs redirect into the authenticated experience.

## Verification performed

- `npx prisma validate` — passed.
- `npm run typecheck` — passed.
- `npm run lint` — passed.
- `npm test` — passed, 18 tests across 5 files.
- `npm run test:e2e` — passed, 3 browser checks for bilingual public pages, separate customer/staff sign-in and unauthenticated catalogue/media/API denial.
- `npm run build` — passed. The build output included the private catalogue image files in the authenticated media route's trace manifest.

## Not verified or not configured

- The migration `prisma/migrations/20261206220000_customer_portal/migration.sql` has **not** been applied to any database. The local environment is configured with a production database, and no isolated staging database or verified backup/restore path was available. Database-backed registration, approval, customer isolation and document workflows therefore have not been exercised end to end.
- Do not run `npm run db:migrate:deploy` against the current `.env` or production until an isolated staging database and verified backup are available. Apply this additive migration in staging, verify existing records and flows, then schedule the production migration.
- Email verification, password recovery, MFA and outbound email are not enabled because no verified email/auth provider is configured. In-app registration and approval notifications are implemented; the application does not claim email was sent.
- Customer accounts currently have one login per customer profile. Organization invitations and multi-user membership are not implemented. A customer cannot self-associate with a CRM record by company name.
- Company details are read-only in the portal; customers contact ODEM to request changes. Customer quotation acceptance, payment evidence upload, downloadable commercial PDFs and delivery event timelines remain dependent on additional business workflow and document-generation work.
- The browser suite verifies public security boundaries and sign-in page separation. It does not replace authenticated integration tests for separate customer accounts or employee permissions.
- The production build reported that a metadata base was not available for the root social image route; this does not fail the build but should be resolved against the final deployment domain.

## Deployment sequence

1. Provision a staging Postgres database separate from production and take/verify a restorable backup or snapshot.
2. Run `npm run db:migrate:deploy` against staging, then validate registration, approval, suspended-account denial, customer ownership filters, pricing and quotation workflow using separate customer and employee accounts.
3. Configure approved email/MFA providers if required, then run the production build and staging smoke tests.
4. Back up production, apply the reviewed additive migration, and deploy the matching application release. Keep rollback steps and a post-deployment smoke check ready.
