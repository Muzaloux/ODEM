# Invoicing

Invoices can be drafted directly or generated from an open sales order. Order conversion preserves the recorded prices and line snapshots. Invoice issue requires configured tax classification/rates and writes a customer-account debit; invoice status is independent of payment status.

Amounts use PostgreSQL Decimal and server-side rounding. The current implementation records snapshots and ledger effects, but it does not generate invoice PDFs, email invoices, book a general-ledger journal or make jurisdiction-specific tax claims.
