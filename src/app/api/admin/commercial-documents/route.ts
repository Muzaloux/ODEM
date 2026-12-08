import { Prisma } from "@/generated/prisma/client";
import { commercialDocumentSchema } from "@/features/sales/validation";
import { calculateCommercialDraft, commercialWritePermission } from "@/features/sales/draft-calculation";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { prisma } from "@/lib/prisma";

const access: Record<string, string> = commercialWritePermission;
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
    const input = parsed.data;
    const [company, { currency, customer, now, lines, subtotal, taxTotal, total }] = await Promise.all([
      prisma.companyProfile.findFirst({ orderBy: { createdAt: "asc" } }),
      calculateCommercialDraft(input),
    ]);
    const year = now.getFullYear();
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
