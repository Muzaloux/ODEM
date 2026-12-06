import { z } from "zod";
export const commercialDocumentSchema = z.object({
  type: z.enum(["QUOTATION", "PROFORMA", "SALES_ORDER", "INVOICE"]), customerId: z.string().min(1), currency: z.string().trim().length(3).default("XAF"),
  validUntil: z.coerce.date().optional(), dueAt: z.coerce.date().optional(), notes: z.string().trim().max(3000).optional(), sourceDocumentId: z.string().optional(),
  lines: z.array(z.object({ variantId: z.string().min(1), packagingId: z.string().optional(), quantity: z.string().regex(/^\d+(?:\.\d{1,4})?$/).refine((x) => Number(x) > 0), description: z.string().trim().max(300).optional() })).min(1).max(100),
});
export const taxConfigurationSchema = z.object({ classification: z.string().trim().min(1).max(80), labelEn: z.string().trim().min(1).max(100), labelFr: z.string().trim().min(1).max(100), ratePercent: z.string().regex(/^\d+(?:\.\d{1,4})?$/), effectiveFrom: z.coerce.date().default(() => new Date()), expiresAt: z.coerce.date().optional(), active: z.boolean().default(true) }).refine((v) => Number(v.ratePercent) <= 100, { message: "Rate must be at most 100 percent.", path: ["ratePercent"] });
