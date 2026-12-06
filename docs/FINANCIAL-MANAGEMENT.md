# Financial management

Financial account balances are derived from the transaction ledger. Transfers write paired account entries and support idempotency keys; balance adjustments and cash reconciliations use separate approval. Closed periods reject new ledger postings. Expenses remain non-cash until payment is confirmed. The current cash-flow API groups ledger activity by currency; cross-currency totals are intentionally not combined.
