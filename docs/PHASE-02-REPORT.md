# Phase 2: product catalogue and inventory

## Implemented

- Prisma schema for bilingual categories and brands; products, variants, images and packaging; measurement units; effective-dated price lists and immutable price history; warehouses; inventory balances and operation idempotency; batches; immutable stock movements; adjustment and transfer records; and import previews/errors.
- Additive PostgreSQL migration at `prisma/migrations/20261204180000_phase_2_catalogue_inventory/migration.sql`. The Phase 1 migration remains unchanged.
- Draft-first product creation, category/brand/unit validation, product update/archive, package conversion snapshots and effective-dated pricing services.
- Permission-checked product/category/brand/warehouse APIs and product list/detail/create/update/archive endpoints.
- Idempotent, serializable goods reception, dispatch and warehouse transfer endpoints. Decimal quantities are converted to base units; FEFO batch allocation is supported for dispatch; stock movements are append-only; concurrent updates use version checks/retries.
- Public catalogue JSON endpoint at `GET /api/catalog/products`, restricted to active, published and publicly visible products. Public prices are retail only and opt-in; availability is a boolean and opt-in. Costs and internal stock counts are excluded.
- Product and inventory views in the admin area, including bilingual product labels. Product-level stock availability is hidden unless the viewer has inventory permission.
- English/French product and inventory seed data, initial units, a primary warehouse, role permissions, and Decimal/FEFO/valuation unit tests.

## Not yet implemented

- Adjustment stocktake creation and approval APIs/UI, transfer UI, movement/batch/valuation reports and exports.
- Product price/variant/packaging editing screens and dedicated category, brand, measurement-unit, and warehouse administration screens.
- Excel template/download, preview, row validation and confirmation workflows. Spreadsheet parsing was intentionally not retained as a dependency because no import workflow consumes it yet.
- Product image upload/processing/storage and public image delivery. `ProductImage` is only the schema foundation.
- Public website integration consuming the catalogue API.
- End-to-end PostgreSQL checks and application of the migration. Docker could not fetch the PostgreSQL image in this environment.

## Migration and safety

The existing Phase 1 migration has not been edited. The Phase 2 SQL was generated as a separate additive migration from the current Prisma schema. It has not been run, seeded, or applied to a database. No database was reset or modified. Do not publish a product automatically: new product creation defaults to draft and private.

## Verification

The Phase 2 unit tests cover exact packaging conversion, countable quantity checks, weighted average cost, zero-cost handling, expiry separation, and FEFO allocation. `npm run typecheck`, `npm run lint`, `npm test` (2 files, 8 tests), and `npm run build` passed in this workspace. Database migration and integration behavior remain unverified without PostgreSQL.
