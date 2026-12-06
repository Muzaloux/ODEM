# Route verification

Audit date: 2026-12-06

## Discovered routes

The installed Next.js 16.5.0 production build discovered the routes below. The `[locale]` segment supports `en` and `fr`; `[page]`, `[id]`, and `[slug]` are dynamic segments.

- Public pages: `/[locale]`, `/[locale]/[page]`, `/[locale]/login`, `/[locale]/change-password`, `/[locale]/products`, `/[locale]/products/[slug]`.
- Administration pages: `/[locale]/admin` and pages for audit, customers, customer details, deliveries, enquiries, inventory, leads, notifications, opportunities, payments, products, receivables, sales, settings, suppliers, supplier details, system health, tasks, tax, users, and website content.
- API routes: Next.js build output lists 87 handlers under `/api`, covering auth, public enquiries and catalogue, internal scheduled jobs, and administration for business modules.
- Platform routes: `/robots.txt` and `/sitemap.xml`.

The catch-all page route is a dynamic CMS route, so its valid slugs depend on persisted content. The route inventory does not prove that every dynamic record or role-specific page works.

## Verification results

- Production compilation and static route discovery: passed (`npm run build`).
- Compiled production process: starts and reports ready on port 3000.
- Compiled page requests: failed with HTTP 500 because the current local `APP_URL` is HTTP while runtime production validation requires an HTTPS origin.
- Existing Playwright suite: not completed. Its web server attempted port 3001 after port 3000 was occupied, while the test base URL remained port 3000; the production server returned 500. The test run was stopped after confirming the configuration mismatch.
- English and French content assertions: not verified in a successful browser session.
- Administrative pages, authentication, dynamic detail pages, navigation, CRUD, transactions, mobile layouts, and populated/empty database scenarios: not verified.

## Preconditions for a complete route run

1. Configure a dedicated local or test PostgreSQL database and point `DATABASE_URL` at it. Do not use a production database for browser tests or demo data.
2. Start PostgreSQL and apply migrations, then seed foundational data and create an authorized test administrator.
3. Run the Playwright suite with one server on the configured base URL. Keep the server and `baseURL` aligned.
4. Add authenticated route coverage using records from the isolated test database, and verify both supported locales.
