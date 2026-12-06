# Deliveries

Admin → Deliveries dispatches the remaining quantities of an open sales order from a selected active warehouse. Each dispatch creates a delivery-note snapshot and calls the central stock-movement service. Batch-tracked variants use FEFO allocation; the dispatch is idempotent and audited. The API accepts partial base quantities per order line.

Customer proof-of-delivery capture, delivered/failed status, print templates, multi-warehouse split planning and a line-level partial-dispatch UI remain future work.
