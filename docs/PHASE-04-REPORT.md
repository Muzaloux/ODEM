# Phase 4 report: sales documents and receivables

## Implemented

- Commercial drafts capture company/customer/address and product/variant/packaging/pricing/tax snapshots. Money is calculated on the server with `Prisma.Decimal`; annual sequences are allocated transactionally per document type.
- Quotations can be issued, accepted or rejected. Accepting an issued quote creates a sales order from the same snapshots. Sales orders can produce one invoice without refreshing the quoted prices.
- Invoice issue creates a customer-account debit. Tax classification and an effective configured rate are required for invoice issue; no default rate is asserted. Rates can be configured under Admin → Tax.
- Customer payments are recorded as drafts. Confirmation appends a cash receipt, receipt snapshot and customer-account credit together. Reversal records a reason, cash outflow and AR debit; it is not a silent delete.
- Approved customer opening balances are added to the customer account ledger. The receivables page calculates invoice aging from issued invoices and confirmed allocations.
- Sales-order dispatch writes a delivery note and calls the shared inventory movement service. Batch-tracked stock uses FEFO selection. Physical stock is not deducted when a quote or sales order is created.

## Remaining work

- Quotations, invoices and delivery notes currently share a commercial-document table and JSON line snapshots; dedicated relational line tables have not been added.
- Reservation balances and reservation expiry/release are not implemented. Staff can dispatch a full remaining order in the UI; the API supports partial line quantities.
- Payment allocations are accepted by the API but the UI currently records unallocated advances. The payment status is separate from invoice status; broader credit-limit checks and aging-based reminders remain.
- Credit-note issue, sales-return inspection/restock, refunds unrelated to payment reversal, statements, PDF output, email delivery, complete pro-forma conversions, detailed tax reporting, revenue/COGS dashboards and exports remain.
- The migration is additive and generated but has not been applied to a live or local database in this session. Database-backed integration behavior still requires an available PostgreSQL environment.

## Verification

Prisma validation, TypeScript, ESLint, the unit suite and production build pass. Unit tests cover decimal line rounding and commercial total aggregation. Dependency audit reports zero production vulnerabilities. The database was unreachable during the initial sitemap build attempt; the sitemap was made request-time dynamic, after which the production build passed.
