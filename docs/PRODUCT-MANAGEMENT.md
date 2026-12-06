# Product catalogue foundation

Products are private drafts until publication is explicitly enabled by an authorized user. Categories and brands are bilingual; variants use a base unit and can define packaging options with a Decimal conversion factor. Price records have a type, currency, minimum quantity, effective date, optional expiry and append-only price history.

The product service rejects inactive categories/brands/units, validates package conversions, requires one default variant for a multi-variant product, and locks base-unit/tracking changes after movements. Product archive is blocked while stock remains. The current admin screen supports draft creation and listing; rich editing and dedicated catalogue administration screens remain future work.

The public API is `GET /api/catalog/products`. It returns only active, published, publicly visible products from active, public categories. Retail prices are included only when public pricing is enabled. Availability is a boolean only when the product explicitly enables it. The API does not expose cost, warehouse identity, internal notes or exact stock quantities.
