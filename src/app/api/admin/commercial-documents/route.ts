import { Prisma } from "@/generated/prisma/client";
import { commercialDocumentSchema } from "@/features/sales/validation";
import { calculateCommercialLine } from "@/features/sales/math";
import { resolveCustomerPrice } from "@/features/crm/crm.service";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { prisma } from "@/lib/prisma";

const access: Record<string, string> = { QUOTATION: "quotations.manage", PROFORMA: "invoices.create", SALES_ORDER: "orders.manage", INVOICE: "invoices.create" };
const prefixes = { QUOTATION: "QUO", PROFORMA: "PRO", SALES_ORDER: "SO", INVOICE: "INV" } as const;

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams; const type = params.get("type");
    if (!type || !access[type]) return Response.json({ error: "Choose a valid document type." }, { status: 400 });
    await requireApiPermission(access[type]!);
    const items = await prisma.commercialDocument.findMany({ where: { type: type as never, ...(params.get("status") ? { status: params.get("status") as never } : {}) }, include: { customer: { select: { reference: true, registeredName: true, tradingName: true } } }, orderBy: { createdAt: "desc" }, take: 100 });
    return Response.json({ items });
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request) {
  let actor: string; let raw: unknown;
  try { raw = await request.json(); } catch { return jsonBodyError(); }
  const parsed = commercialDocumentSchema.safeParse(raw);
  if (!parsed.success) return Response.json({ error: "Invalid commercial document.", issues: parsed.error.flatten() }, { status: 400 });
  try { actor = await requireApiPermission(access[parsed.data.type]); } catch (error) { return apiError(error); }
  try {
    const input = parsed.data; const currency = input.currency.toUpperCase();
    const [company, customer] = await Promise.all([
      prisma.companyProfile.findFirst({ orderBy: { createdAt: "asc" } }),
      prisma.customer.findUnique({ where: { id: input.customerId }, include: { addresses: { where: { active: true } } } }),
    ]);
    if (!customer) return Response.json({ error: "Customer not found." }, { status: 404 });
    if (customer.preferredCurrency !== currency) return Response.json({ error: "Document currency must match the customer's preferred currency." }, { status: 409 });
    const now = new Date(); const lines: Prisma.InputJsonObject[] = []; let subtotal = new Prisma.Decimal(0); let taxTotal = new Prisma.Decimal(0);
    for (const line of input.lines) {
      const variant = await prisma.productVariant.findUnique({ where: { id: line.variantId }, include: { product: { include: { category: true, brand: true } }, baseUnit: true, packagings: true } });
      if (!variant?.active || variant.product.status !== "ACTIVE") return Response.json({ error: "Each line must use an active sellable product." }, { status: 409 });
      const packaging = line.packagingId ? variant.packagings.find((item) => item.id === line.packagingId && item.active) : null;
      if (line.packagingId && !packaging) return Response.json({ error: "Packaging does not belong to the selected variant." }, { status: 400 });
      const quantity = new Prisma.Decimal(line.quantity);
      if (quantity.lt(variant.minimumSellingQuantity)) return Response.json({ error: "Quantity is below the product's minimum selling quantity." }, { status: 400 });
      const resolved = await resolveCustomerPrice({ customerId: customer.id, variantId: variant.id, packagingId: packaging?.id, quantity: line.quantity, at: now });
      if (resolved.currency !== currency) return Response.json({ error: "Price currency does not match the document currency." }, { status: 409 });
      const unitPrice = new Prisma.Decimal(resolved.amount);
      const classification = variant.product.taxClassification;
      const tax = classification ? await prisma.taxConfiguration.findFirst({ where: { classification, active: true, effectiveFrom: { lte: now }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }, orderBy: { effectiveFrom: "desc" } }) : null;
      const calculated = calculateCommercialLine(quantity, unitPrice, tax?.ratePercent ?? 0); const amount = calculated.subtotal; const lineTax = calculated.tax;
      subtotal = subtotal.add(amount); taxTotal = taxTotal.add(lineTax);
      lines.push({ variantId: variant.id, productName: variant.product.nameEn, productNameFr: variant.product.nameFr, variantName: variant.nameEn, variantNameFr: variant.nameFr, sku: variant.sku, packagingId: packaging?.id ?? null, packagingName: packaging?.nameEn ?? variant.baseUnit.nameEn, packagingNameFr: packaging?.nameFr ?? variant.baseUnit.nameFr, conversionFactor: packaging?.unitsPerPackage.toString() ?? "1", baseQuantity: quantity.mul(packaging?.unitsPerPackage ?? 1).toString(), quantity: quantity.toString(), unitPrice: unitPrice.toFixed(2), priceSource: resolved.source, lineSubtotal: amount.toFixed(2), taxClassification: classification, taxRatePercent: tax?.ratePercent.toString() ?? null, taxAmount: lineTax.toFixed(2), description: line.description ?? variant.product.nameEn });
    }
    const total = subtotal.add(taxTotal); const year = now.getFullYear();
    const document = await prisma.$transaction(async (tx) => {
      const sequence = await tx.documentSequence.upsert({ where: { documentType_issuanceYear: { documentType: input.type, issuanceYear: year } }, create: { documentType: input.type, issuanceYear: year, prefix: prefixes[input.type], nextNumber: 2 }, update: { nextNumber: { increment: 1 } } });
      const reference = `${sequence.prefix}-${year}-${String(sequence.nextNumber - 1).padStart(6, "0")}`;
      const addressSnapshot = (address: (typeof customer.addresses)[number] | undefined) => address ? { label: address.label, addressType: address.addressType, country: address.country, region: address.region, city: address.city, neighborhood: address.neighborhood, streetAddress: address.streetAddress, contactName: address.contactName, telephone: address.telephone, deliveryInstructions: address.deliveryInstructions } : null;
      const snapshot: Prisma.InputJsonObject = { schemaVersion: 1, capturedAt: now.toISOString(), taxStatus: lines.every((line) => line.taxClassification && line.taxRatePercent !== null) ? "CONFIGURED" : "UNCONFIGURED", company: company ? { registeredName: company.registeredName, tradingName: company.tradingName, address: company.address, telephone: company.telephone, email: company.email, niu: company.niu, rccm: company.rccm } : null, customer: { reference: customer.reference, registeredName: customer.registeredName, tradingName: customer.tradingName, primaryContactName: customer.primaryContactName, telephone: customer.telephone, email: customer.email, niu: customer.niu, rccm: customer.rccm, billingAddress: addressSnapshot(customer.addresses.find((address) => address.isDefaultBilling)), deliveryAddress: addressSnapshot(customer.addresses.find((address) => address.isDefaultDelivery)) }, lines };
      const created = await tx.commercialDocument.create({ data: { reference, type: input.type, currency, customerId: customer.id, sourceDocumentId: input.sourceDocumentId ?? null, snapshot, lines, subtotal, taxTotal, total, validUntil: input.validUntil, dueAt: input.dueAt, notes: input.notes, createdById: actor } });
      await tx.commercialDocumentEvent.create({ data: { documentId: created.id, actorId: actor, toStatus: "DRAFT", note: "Document created from current customer and price records." } });
      await tx.auditLog.create({ data: { userId: actor, action: "commercial_document.created", entity: "CommercialDocument", entityId: created.id, metadata: { type: created.type, reference, total: total.toFixed(2), currency } } });
      return created;
    }, { isolationLevel: "Serializable" });
    return Response.json(document, { status: 201 });
  } catch (error) { return apiError(error); }
}
