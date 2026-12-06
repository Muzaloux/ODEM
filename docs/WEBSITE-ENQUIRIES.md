# Website enquiries

The public quote and contact forms accept a name, message and at least one contact method. Product requests may include selected product, variant, packaging and quantity. The public API validates and persists each request, applies a short duplicate suppression window, and returns a reference.

Staff with CRM view permission review submissions under Admin → Website enquiries. Status updates are audited. Conversion to a lead is explicit and uses `leads.convert`; enquiry submission does not create a customer, quote, order, invoice or receivable.
