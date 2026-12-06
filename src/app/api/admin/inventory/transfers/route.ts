import { Prisma, StockMovementType } from "@/generated/prisma/client";
import { transferSchema } from "@/features/inventory/validation";
import { allocateVariantBatches, applyStockMovement, newReference, runIdempotentOperation } from "@/features/inventory/inventory.service";
import { InventoryError } from "@/features/inventory/errors";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";

export async function POST(request: Request) {
  let userId: string;
  try { userId = await requireApiPermission("inventory.transfer"); } catch (error) { return apiError(error); }
  let raw: unknown;
  try { raw = await request.json(); } catch { return jsonBodyError(); }
  const parsed = transferSchema.safeParse(raw);
  if (!parsed.success) return Response.json({ error: "Invalid transfer information.", issues: parsed.error.flatten() }, { status: 400 });
  if (parsed.data.sourceWarehouseId === parsed.data.destinationWarehouseId) return Response.json({ error: "Choose different source and destination warehouses." }, { status: 400 });
  const key = request.headers.get("idempotency-key");
  if (!key) return Response.json({ error: "Idempotency-Key header is required." }, { status: 400 });

  try {
    const result = await runIdempotentOperation({ key, userId, type: "inventory.transfer", payload: parsed.data }, async (tx, operationId) => {
      const [source, destination] = await Promise.all([
        tx.warehouse.findUnique({ where: { id: parsed.data.sourceWarehouseId } }),
        tx.warehouse.findUnique({ where: { id: parsed.data.destinationWarehouseId } }),
      ]);
      if (!source?.active || !destination?.active) throw new InventoryError("WAREHOUSE_UNAVAILABLE", "Both transfer warehouses must be active.", 404);
      const reference = newReference("TRF");
      const transfer = await tx.stockTransfer.create({ data: { reference, sourceWarehouseId: source.id, destinationWarehouseId: destination.id, status: "DRAFT", notes: parsed.data.notes ?? null, createdById: userId } });
      const movements = [];
      for (const [lineIndex, line] of parsed.data.items.entries()) {
        const variant = await tx.productVariant.findUnique({ where: { id: line.variantId }, include: { product: true, baseUnit: true } });
        if (!variant || !variant.active || variant.product.status !== "ACTIVE") throw new InventoryError("PRODUCT_UNAVAILABLE", "A transfer line contains an inactive product variant.", 404);
        const packaging = line.packagingId ? await tx.productPackaging.findUnique({ where: { id: line.packagingId } }) : null;
        if (line.packagingId && (!packaging?.active || packaging.variantId !== variant.id)) throw new InventoryError("INVALID_PACKAGING", "Packaging option does not belong to this variant.");
        const factor = packaging?.unitsPerPackage ?? new Prisma.Decimal(1);
        const totalBase = new Prisma.Decimal(line.quantity).mul(factor);
        if (totalBase.lte(0) || (variant.countable && !totalBase.isInteger())) throw new InventoryError("INVALID_QUANTITY", "Transfer quantities must be positive whole base units for countable products.");
        let allocations: { batchId: string | null; quantity: Prisma.Decimal; lotNumber?: string; manufactureDate?: Date | null; expiryDate?: Date | null; costPerBase?: Prisma.Decimal | null }[];
        if (variant.trackBatch) {
          const batchAllocations = line.batchId
            ? [{ batchId: line.batchId, quantity: totalBase }]
            : await allocateVariantBatches(tx, variant.id, source.id, totalBase);
          allocations = [];
          for (const allocation of batchAllocations) {
            const batch = await tx.inventoryBatch.findUnique({ where: { id: allocation.batchId } });
            if (!batch || batch.warehouseId !== source.id || batch.variantId !== variant.id) throw new InventoryError("INVALID_BATCH", "A selected batch does not belong to the source warehouse.");
            allocations.push({ batchId: batch.id, quantity: allocation.quantity, lotNumber: batch.lotNumber, manufactureDate: batch.manufactureDate, expiryDate: batch.expiryDate, costPerBase: batch.purchaseCostPerBase });
          }
        } else allocations = [{ batchId: null, quantity: totalBase }];

        for (const [allocationIndex, allocation] of allocations.entries()) {
          const entered = allocation.quantity.div(factor);
          const sourceBalance = await tx.inventoryBalance.findUnique({ where: { variantId_warehouseId: { variantId: variant.id, warehouseId: source.id } } });
          const unitCost = allocation.costPerBase ?? sourceBalance?.averageUnitCost ?? null;
          const lineKey = `${operationId}-${lineIndex}-${allocationIndex}`;
          const outbound = await applyStockMovement(tx, {
            variantId: variant.id, warehouseId: source.id, type: StockMovementType.WAREHOUSE_TRANSFER_OUT,
            quantity: entered.toString(), packagingId: line.packagingId, batchId: allocation.batchId,
            reason: parsed.data.notes || `Transfer ${reference}`, referenceType: "TRANSFER", referenceId: reference,
            idempotencyKey: `${lineKey}-out`, createdById: userId,
          });
          const inbound = await applyStockMovement(tx, {
            variantId: variant.id, warehouseId: destination.id, type: StockMovementType.WAREHOUSE_TRANSFER_IN,
            quantity: entered.toString(), packagingId: line.packagingId,
            batch: allocation.lotNumber ? { lotNumber: allocation.lotNumber, manufactureDate: allocation.manufactureDate, expiryDate: allocation.expiryDate } : undefined,
            purchaseCostPerPackage: unitCost === null ? null : unitCost.mul(factor).toString(),
            reason: parsed.data.notes || `Transfer ${reference}`, referenceType: "TRANSFER", referenceId: reference,
            idempotencyKey: `${lineKey}-in`, createdById: userId,
          });
          await tx.stockTransferItem.create({ data: {
            transferId: transfer.id, variantId: variant.id, packagingId: packaging?.id ?? null, batchId: allocation.batchId,
            enteredQuantity: entered, conversionFactorSnapshot: factor, baseQuantity: allocation.quantity,
            unitNameSnapshot: packaging?.nameEn ?? variant.baseUnit.nameEn, costSnapshot: unitCost,
          } });
          movements.push({ outbound, inbound });
        }
      }
      await tx.stockTransfer.update({ where: { id: transfer.id }, data: { status: "COMPLETED", completedAt: new Date() } });
      await tx.auditLog.create({ data: { userId, action: "inventory.transfer", entity: "StockTransfer", entityId: transfer.id, metadata: { reference, sourceWarehouseId: source.id, destinationWarehouseId: destination.id, lineCount: parsed.data.items.length } } });
      return { id: transfer.id, reference, status: "COMPLETED", movementCount: movements.length, movements };
    });
    return Response.json({ ...result.result, replayed: result.replayed }, { status: result.replayed ? 200 : 201 });
  } catch (error) { return apiError(error); }
}
