import { z } from "zod";
import { createHash } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { applyStockMovement, allocateVariantBatches, runIdempotentOperation } from "@/features/inventory/inventory.service";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { archiveAtIssue, freezeDocumentIdentity } from "@/features/documents/archive";
import { prisma } from "@/lib/prisma";
import { canonicalHash } from "@/features/inventory/math";
const schema = z.object({ salesOrderId: z.string().min(1), warehouseId: z.string().min(1), lines: z.array(z.object({ lineIndex: z.number().int().min(0), baseQuantity: z.string().regex(/^\d+(?:\.\d{1,4})?$/) })).max(100).optional() });
type OrderLine = { variantId: string; packagingId: string | null; packagingName: string; conversionFactor: string; baseQuantity: string; quantity: string; [key: string]: unknown };

export async function GET() { try { await requireApiPermission("deliveries.manage"); const items = await prisma.commercialDocument.findMany({ where: { type: "DELIVERY_NOTE" }, include: { customer: { select: { reference: true, registeredName: true } } }, orderBy: { createdAt: "desc" }, take: 100 }); return Response.json({ items }); } catch (error) { return apiError(error); } }

export async function POST(request: Request) {
  let actor: string; try { actor = await requireApiPermission("deliveries.manage"); } catch (error) { return apiError(error); }
  let raw: unknown; try { raw = await request.json(); } catch { return jsonBodyError(); }
  const parsed = schema.safeParse(raw); if (!parsed.success) return Response.json({ error: "Invalid delivery request.", issues: parsed.error.flatten() }, { status: 400 });
  const key = request.headers.get("Idempotency-Key") ?? ""; if (key.length < 8 || key.length > 200) return Response.json({ error: "Provide an Idempotency-Key header.", code: "IDEMPOTENCY_KEY_REQUIRED" }, { status: 400 });
  try {
    const data = parsed.data;
    const [order, warehouse] = await Promise.all([prisma.commercialDocument.findUnique({ where: { id: data.salesOrderId } }), prisma.warehouse.findUnique({ where: { id: data.warehouseId } })]);
    if (!order || order.type !== "SALES_ORDER" || order.status !== "ISSUED") return Response.json({ error: "Choose an open sales order." }, { status: 409 });
    if (!warehouse?.active) return Response.json({ error: "Choose an active warehouse." }, { status: 404 });
    const payload = { orderId: order.id, warehouseId: warehouse.id, requestedLines: data.lines ?? null };
    const requestHash = createHash("sha256").update(canonicalHash(payload)).digest("hex");
    const priorOperation = await prisma.inventoryOperation.findUnique({ where: { idempotencyKey: `sales-delivery:${key}` } });
    if (priorOperation) {
      if (priorOperation.requestHash !== requestHash || priorOperation.operationType !== "sales.delivery.dispatch") return Response.json({ error: "This idempotency key was already used for a different dispatch.", code: "IDEMPOTENCY_CONFLICT" }, { status: 409 });
      return Response.json({ ...(priorOperation.result as object), replayed: true });
    }
    const sourceLines = order.lines as unknown as OrderLine[];
    const prior = await prisma.commercialDocument.findMany({ where: { type: "DELIVERY_NOTE", status: "DISPATCHED", sourceDocumentId: order.id }, select: { lines: true } });
    const delivered = new Map<number, Prisma.Decimal>();
    for (const note of prior) for (const line of note.lines as unknown as (OrderLine & { lineIndex: number })[]) delivered.set(line.lineIndex, (delivered.get(line.lineIndex) ?? new Prisma.Decimal(0)).add(line.baseQuantity));
    const requests = data.lines ?? sourceLines.map((line, lineIndex) => ({ lineIndex, baseQuantity: new Prisma.Decimal(line.baseQuantity).sub(delivered.get(lineIndex) ?? 0).toString() })).filter((line) => new Prisma.Decimal(line.baseQuantity).gt(0));
    if (!requests.length) return Response.json({ error: "This order has no remaining quantity to deliver." }, { status: 409 });
    for (const row of requests) { const source = sourceLines[row.lineIndex]; if (!source || !new Prisma.Decimal(row.baseQuantity).gt(0) || new Prisma.Decimal(row.baseQuantity).gt(new Prisma.Decimal(source.baseQuantity).sub(delivered.get(row.lineIndex) ?? 0))) return Response.json({ error: "Delivery quantity exceeds the sales order's remaining quantity." }, { status: 409 }); }
    const result = await runIdempotentOperation({ key: `sales-delivery:${key}`, userId: actor, type: "sales.delivery.dispatch", payload }, async (tx) => {
      const year = new Date().getFullYear();
      const sequence = await tx.documentSequence.upsert({ where: { documentType_issuanceYear: { documentType: "DELIVERY_NOTE", issuanceYear: year } }, create: { documentType: "DELIVERY_NOTE", issuanceYear: year, prefix: "DN", nextNumber: 2 }, update: { nextNumber: { increment: 1 } } });
      const reference = `${sequence.prefix}-${year}-${String(sequence.nextNumber - 1).padStart(6, "0")}`;
      const lines: Prisma.InputJsonObject[] = requests.map((requestLine) => ({ lineIndex: requestLine.lineIndex, ...sourceLines[requestLine.lineIndex]!, baseQuantity: requestLine.baseQuantity, deliveredQuantity: new Prisma.Decimal(requestLine.baseQuantity).div(sourceLines[requestLine.lineIndex]!.conversionFactor || "1").toFixed(4).replace(/0+$/, "").replace(/\.$/, "") }));
      const delivery = await tx.commercialDocument.create({ data: { reference, type: "DELIVERY_NOTE", status: "DISPATCHED", currency: order.currency, customerId: order.customerId, sourceDocumentId: order.id, snapshot: await freezeDocumentIdentity(tx, order.snapshot, { additions: { orderReference: order.reference, warehouse: { name: warehouse.name }, dispatchedAt: new Date().toISOString() } }), lines, subtotal: 0, taxTotal: 0, total: 0, createdById: actor, issuedAt: new Date() } });
      for (const requestLine of requests) {
        const line = sourceLines[requestLine.lineIndex]!; const variant = await tx.productVariant.findUnique({ where: { id: line.variantId }, include: { baseUnit: true } });
        if (!variant?.active) throw new Error("PRODUCT_UNAVAILABLE");
        const factor = new Prisma.Decimal(line.conversionFactor || "1"); const requestedBase = new Prisma.Decimal(requestLine.baseQuantity);
        const common = { variantId: variant.id, warehouseId: warehouse.id, createdById: actor, packagingId: line.packagingId, type: "GOODS_DISPATCHED" as const, referenceType: "CommercialDocument", referenceId: delivery.id, reason: `Dispatch ${delivery.reference}`, occurredAt: new Date() };
        if (variant.trackBatch) {
          const batches = await allocateVariantBatches(tx, variant.id, warehouse.id, requestedBase);
          for (const [i, allocation] of batches.entries()) await applyStockMovement(tx, { ...common, quantity: "1", batchId: allocation.batchId, baseQuantityOverride: allocation.quantity.toString(), enteredQuantityOverride: allocation.quantity.div(factor).toString(), conversionFactorOverride: factor.toString(), unitNameSnapshotOverride: String(line.packagingName), idempotencyKey: `${delivery.id}:${requestLine.lineIndex}:${i}` });
        } else await applyStockMovement(tx, { ...common, quantity: "1", baseQuantityOverride: requestedBase.toString(), enteredQuantityOverride: requestedBase.div(factor).toString(), conversionFactorOverride: factor.toString(), unitNameSnapshotOverride: String(line.packagingName), idempotencyKey: `${delivery.id}:${requestLine.lineIndex}` });
      }
      await tx.commercialDocumentEvent.create({ data: { documentId: delivery.id, actorId: actor, toStatus: "DISPATCHED", note: `Goods dispatched from warehouse ${warehouse.name}.` } });
      await tx.auditLog.create({ data: { userId: actor, action: "delivery.dispatched", entity: "CommercialDocument", entityId: delivery.id, metadata: { reference, salesOrderId: order.id, warehouseId: warehouse.id, lineCount: requests.length } } });
      return { delivery: { id: delivery.id, reference: delivery.reference, type: delivery.type, status: delivery.status, createdAt: delivery.createdAt.toISOString(), lines }, sourceOrder: order.reference };
    });
    const dispatched = await prisma.commercialDocument.findUnique({ where: { id: result.result.delivery.id } });
    const pdfStatus = dispatched ? await archiveAtIssue(dispatched, actor) : "pending";
    return Response.json({ ...result.result, pdfStatus, replayed: result.replayed }, { status: result.replayed ? 200 : 201 });
  } catch (error) { return apiError(error); }
}
