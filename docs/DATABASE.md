# Database

Phase 1 implements users, authentication, roles and permissions, company profile, system settings, audit logs and login attempts. Phase 2 adds products, catalogue, pricing, packaging, inventory, warehouses, batches, stock movements and import-session foundations.

Phase 3 adds customers, contacts, addresses, pricing and credit approvals, opening balance records, leads, opportunities, activities, tasks, suppliers, supplier contacts/addresses/quotes, and document metadata. Phase 6 adds purchase orders, approvals, goods receipts, supplier invoices and payments, financial accounts and transactions, internal transfers, expenses, reconciliations, adjustments, periods, budgets, landed-cost allocation records, and report snapshots.

Money uses PostgreSQL `Decimal`, never floating point. Finance account balances derive from the transaction ledger. Existing migrations must not be rewritten; Phase 3/6 changes are in an additive migration. Apply migrations with `npm run db:migrate` only after confirming the configured database is the intended environment. Seed reference data with `npm run db:seed`.
# Phase 4/5 additions

`CommercialDocument`, `CommercialDocumentEvent`, `DocumentSequence`, `TaxConfiguration`, `CustomerAccountEntry`, `CustomerPayment`, `CustomerPaymentAllocation`, `BusinessEnquiry` and `WebsiteContent` are introduced by the additive `20261205210000_phase_4_5_sales_enquiries` migration. Document and enquiry records preserve snapshots and business events; they do not store uploaded files.
