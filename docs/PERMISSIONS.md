# Permissions

Permissions use `domain.verb`. Seeded roles are Super Administrator, General Manager, Sales Agent, Accountant and Stock Manager. The Super Administrator receives all seeded permissions. Route handlers enforce permissions server-side; hidden navigation is not authorization. Seed upserts add permissions and default grants without removing existing grants.

Phase 2 adds product, category, brand, unit, pricing, cost-management, inventory operation, warehouse, batch and import/export permissions. `pricing.cost.view` grants cost visibility while `pricing.cost.manage` is required to enter purchase costs; `inventory.view` gates quantity visibility; `warehouses.view` gates warehouse identities; `products.publish` gates publication.

Phase 3 adds customer/supplier view-all, assignment, pricing, credit, verification, CRM activity, and follow-up permissions. Record-level APIs constrain access to assigned records unless a view-all permission is present. Sensitive pricing, credit, supplier verification, and opening-balance requests require independent approval.

Phase 6 adds purchase order, receipt, invoice, payment, expense, financial account, ledger, adjustment, reconciliation, period, budget and reporting permissions. Financial approvals block self-approval. Permissions are defined in `prisma/seed.ts` and the corresponding workflow routes.

Phase 7 adds per-user notification visibility/preferences, system health and automation monitoring permissions. The scheduled reminder route uses a separate bearer secret rather than an employee session and is limited to one fixed, in-app reminder operation. Permission checks also deny users with a temporary password until rotation.

Phase 4/5 adds invoice, quotation, sales-order, payment, delivery, tax-configuration, website-content and report access. Website enquiries are read through CRM permissions and converted to leads only by an explicit `leads.convert` action. Delivery dispatch and customer-payment confirmation/reversal are permission-gated server routes.
