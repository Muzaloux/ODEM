import type { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { resolveCustomerPrice } from "@/features/crm/crm.service";
import { InventoryError } from "@/features/inventory/errors";
import { prisma } from "@/lib/prisma";
import { calculateCommercialLine } from "./math";
import type { commercialDocumentSchema } from "./validation";

export const commercialWritePermission = {
  QUOTATION: "quotations.manage",
  PROFORMA: "invoices.create",
  SALES_ORDER: "orders.manage",
  INVOICE: "invoices.create",
} as const;

export async function calculateCommercialDraft(
  input: z.infer<typeof commercialDocumentSchema>,
) {
  const currency = input.currency.toUpperCase();
  const customer = await prisma.customer.findUnique({
    where: { id: input.customerId },
    include: { addresses: { where: { active: true } } },
  });
  if (!customer)
    throw new InventoryError("DOCUMENT_INPUT", "Customer not found.", 404);
  if (customer.preferredCurrency !== currency)
    throw new InventoryError(
      "DOCUMENT_INPUT",
      "Document currency must match the customer's preferred currency.",
      409,
    );
  const now = new Date();
  const lines: Prisma.InputJsonObject[] = [];
  let subtotal = new Prisma.Decimal(0);
  let taxTotal = new Prisma.Decimal(0);
  for (const line of input.lines) {
    const variant = await prisma.productVariant.findUnique({
      where: { id: line.variantId },
      include: {
        product: { include: { category: true, brand: true } },
        baseUnit: true,
        packagings: true,
      },
    });
    if (!variant?.active || variant.product.status !== "ACTIVE")
      throw new InventoryError(
        "DOCUMENT_INPUT",
        "Each line must use an active sellable product.",
        409,
      );
    const packaging = line.packagingId
      ? variant.packagings.find(
          (item) => item.id === line.packagingId && item.active,
        )
      : null;
    if (line.packagingId && !packaging)
      throw new InventoryError(
        "DOCUMENT_INPUT",
        "Packaging does not belong to the selected variant.",
        400,
      );
    const quantity = new Prisma.Decimal(line.quantity);
    if (quantity.lt(variant.minimumSellingQuantity))
      throw new InventoryError(
        "DOCUMENT_INPUT",
        "Quantity is below the product's minimum selling quantity.",
        400,
      );
    const resolved = await resolveCustomerPrice({
      customerId: customer.id,
      variantId: variant.id,
      packagingId: packaging?.id,
      quantity: line.quantity,
      at: now,
    });
    if (resolved.currency !== currency)
      throw new InventoryError(
        "DOCUMENT_INPUT",
        "Price currency does not match the document currency.",
        409,
      );
    const unitPrice = new Prisma.Decimal(resolved.amount);
    const classification = variant.product.taxClassification;
    const tax = classification
      ? await prisma.taxConfiguration.findFirst({
          where: {
            classification,
            active: true,
            effectiveFrom: { lte: now },
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          },
          orderBy: { effectiveFrom: "desc" },
        })
      : null;
    const calculated = calculateCommercialLine(
      quantity,
      unitPrice,
      tax?.ratePercent ?? 0,
    );
    const amount = calculated.subtotal;
    const lineTax = calculated.tax;
    subtotal = subtotal.add(amount);
    taxTotal = taxTotal.add(lineTax);
    lines.push({
      variantId: variant.id,
      productName: variant.product.nameEn,
      productNameFr: variant.product.nameFr,
      variantName: variant.nameEn,
      variantNameFr: variant.nameFr,
      sku: variant.sku,
      packagingId: packaging?.id ?? null,
      packagingName: packaging?.nameEn ?? variant.baseUnit.nameEn,
      packagingNameFr: packaging?.nameFr ?? variant.baseUnit.nameFr,
      conversionFactor: packaging?.unitsPerPackage.toString() ?? "1",
      baseQuantity: quantity.mul(packaging?.unitsPerPackage ?? 1).toString(),
      quantity: quantity.toString(),
      unitPrice: unitPrice.toFixed(2),
      priceSource: resolved.source,
      lineSubtotal: amount.toFixed(2),
      taxClassification: classification,
      taxRatePercent: tax?.ratePercent.toString() ?? null,
      taxAmount: lineTax.toFixed(2),
      description: line.description ?? variant.product.nameEn,
    });
  }
  return {
    currency,
    customer,
    now,
    lines,
    subtotal,
    taxTotal,
    total: subtotal.add(taxTotal),
  };
}
