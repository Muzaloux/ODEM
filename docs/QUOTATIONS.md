# Quotations

Create a quotation from Admin → Quotations with an active CRM customer and product variant. The server resolves the approved customer price, captures product and customer details, calculates totals and allocates a yearly quotation reference. Issued quotes can be accepted to create a snapshot-preserving sales order or rejected. Draft data is persisted in the commercial-document table; status actions are audited.

Tax treatment is classification-driven. A quote can be issued while tax setup is incomplete, but an invoice cannot be issued until every invoice line has a configured rate.
