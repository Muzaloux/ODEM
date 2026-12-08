export const documentTemplateOptions = [
  { key: "invoice", sampleType: "invoice", permission: "invoices.view", labelEn: "Invoice", labelFr: "Facture" },
  { key: "proforma", sampleType: "proforma", permission: "invoices.view", labelEn: "Pro forma invoice", labelFr: "Facture pro forma" },
  { key: "quotation", sampleType: "quote", permission: "quotations.manage", labelEn: "Quotation", labelFr: "Devis" },
  { key: "sales-order", sampleType: "sales-order", permission: "orders.manage", labelEn: "Sales order", labelFr: "Commande client" },
  { key: "delivery-note", sampleType: "delivery", permission: "deliveries.manage", labelEn: "Delivery note", labelFr: "Bon de livraison" },
  { key: "payment-receipt", sampleType: "receipt", permission: "payments.manage", labelEn: "Payment receipt", labelFr: "Reçu de paiement" },
  { key: "credit-note", sampleType: "credit-note", permission: "invoices.view", labelEn: "Credit note", labelFr: "Avoir" },
  { key: "customer-statement", sampleType: "statement", permission: "reports.view", labelEn: "Customer statement", labelFr: "Relevé client" },
  { key: "purchase-order", sampleType: "purchase", permission: "purchases.view", labelEn: "Purchase order", labelFr: "Bon de commande" },
] as const;
