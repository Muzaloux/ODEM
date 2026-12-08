import type { CommercialDocumentType } from "@/generated/prisma/client";
import { z } from "zod";

export const commercialReadPermission: Partial<Record<CommercialDocumentType, string>> = {
  QUOTATION: "quotations.manage", SALES_ORDER: "orders.manage", INVOICE: "invoices.view", PROFORMA: "invoices.view", DELIVERY_NOTE: "deliveries.manage",
  PAYMENT_RECEIPT: "payments.manage", CREDIT_NOTE: "invoices.view", CUSTOMER_STATEMENT: "reports.view",
} as const;

const party = z.object({
  registeredName: z.string().nullish(), address: z.string().nullish(), telephone: z.string().nullish(),
  email: z.string().nullish(), niu: z.string().nullish(), rccm: z.string().nullish(),
}).nullish();

export const documentSnapshot = z.object({ company: party, customer: party });
export const documentLines = z.array(z.object({
  productName: z.string(), variantName: z.string().nullish(), quantity: z.string(),
  packagingName: z.string().nullish(), unitPrice: z.string(), lineSubtotal: z.string(),
}));
