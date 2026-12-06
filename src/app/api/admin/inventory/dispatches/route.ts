import { Prisma, StockMovementType } from "@/generated/prisma/client";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { newReference, allocateVariantBatches, applyStockMovement, runIdempotentOperation } from "@/features/inventory/inventory.service";
import { convertToBase } from "@/features/inventory/math";
import { dispatchSchema } from "@/features/inventory/validation";
import { InventoryError } from "@/features/inventory/errors";
export async function POST(request: Request) {
  let userId: string; try { userId = await requireApiPermission("inventory.dispatch"); } catch (error) { return apiError(error); }
  let body: unknown; try { body = await request.json(); } catch { return jsonBodyError(); }
  const parsed = dispatchSchema.safeParse(body); if (!parsed.success) return Response.json({ error: "Invalid dispatch information.", issues: parsed.error.flatten() }, { status: 400 });
  const key = request.headers.get("idempotency-key"); if (!key) return Response.json({ error: "Idempotency-Key header is required." }, { status: 400 });
  try {
    const operation = await runIdempotentOperation({ key, userId, type: "stock.dispatch", payload: parsed.data }, async (tx, operationId) => {
      const reference = newReference("DSP"); const movements = [];
      for (let i = 0; i < parsed.data.items.length; i++) {
        const item = parsed.data.items[i];
        const variant = await tx.productVariant.findUnique({ where: { id: item.variantId }, include: { baseUnit: true } });
        if (!variant) throw new InventoryError("VARIANT_NOT_FOUND", "Product variant not found.", 404);
        const packaging = item.packagingId ? await tx.productPackaging.findUnique({ where: { id: item.packagingId } }) : null;
        if (item.packagingId && (!packaging?.active || packaging.variantId !== variant.id)) throw new InventoryError("INVALID_PACKAGING", "Packaging option does not belong to this variant.");
        const factor = packaging?.unitsPerPackage ?? new Prisma.Decimal(1);
        const baseQuantity = convertToBase(item.quantity, factor, variant.countable).baseQuantity;
        if (!variant.trackBatch || item.batchId) {
          movements.push(await applyStockMovement(tx, { variantId: item.variantId, warehouseId: parsed.data.warehouseId, type: StockMovementType.GOODS_DISPATCHED, quantity: item.quantity, packagingId: item.packagingId, batchId: item.batchId, reason: parsed.data.reason, referenceType: "DISPATCH", referenceId: reference, idempotencyKey: `${operationId}-${i}`, createdById: userId, occurredAt: parsed.data.dispatchedAt }));
        } else {
          const allocations = await allocateVariantBatches(tx, variant.id, parsed.data.warehouseId, baseQuantity);
          for (let batchIndex = 0; batchIndex < allocations.length; batchIndex++) {
            const allocation = allocations[batchIndex]; const entered = allocation.quantity.div(factor);
            movements.push(await applyStockMovement(tx, { variantId: item.variantId, warehouseId: parsed.data.warehouseId, type: StockMovementType.GOODS_DISPATCHED, quantity: entered.toString(), enteredQuantityOverride: entered.toString(), baseQuantityOverride: allocation.quantity.toString(), conversionFactorOverride: factor.toString(), unitNameSnapshotOverride: packaging?.nameEn ?? variant.baseUnit.nameEn, packagingId: item.packagingId, batchId: allocation.batchId, reason: parsed.data.reason, referenceType: "DISPATCH", referenceId: reference, idempotencyKey: `${operationId}-${i}-${batchIndex}`, createdById: userId, occurredAt: parsed.data.dispatchedAt }));
          }
        }
      }
      await tx.auditLog.create({ data: { userId, action: "inventory.dispatch", entity: "StockMovement", entityId: reference, metadata: { lineCount: parsed.data.items.length, warehouseId: parsed.data.warehouseId, externalReference: parsed.data.externalReference ?? null } } });
      return { reference, externalReference: parsed.data.externalReference ?? null, movementCount: movements.length, movements };
    });
    return Response.json({ ...operation.result, replayed: operation.replayed }, { status: operation.replayed ? 200 : 201 });
  } catch (error) { return apiError(error); }
}
