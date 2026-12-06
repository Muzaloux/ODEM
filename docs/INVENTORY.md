# Inventory foundation

Inventory quantities are stored as PostgreSQL Decimal values in each variant's base unit. Packaging conversions are snapshotted on movements so later display changes cannot rewrite historical quantities. `InventoryBalance` is a current summary; `StockMovement` is the immutable ledger. Stock updates run in serializable transactions, use optimistic balance versions, and reject negative balances.

The reception and dispatch endpoints require `Idempotency-Key`, record an operation result for safe retries, and write audit events in the same transaction. Batch-tracked dispatches allocate FEFO, excluding expired lots. Warehouse identity and cost visibility are permission-gated. Reservations are modeled but sales-order reservation flows are not implemented in Phase 2.

The schema includes stock adjustments, transfers, batches and imports. Warehouse transfers are implemented as atomic paired ledger movements with idempotent replay and batch/cost snapshots. Stock adjustment approval workflows, transfer UI, valuation reports, and import/export flows are not yet implemented. Expired stock requires a controlled adjustment/disposal workflow before it can be removed.
