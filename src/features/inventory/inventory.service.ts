import { createHash, randomUUID } from "node:crypto";
import { Prisma, StockMovementType } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { allocateBatches, canonicalHash, convertToBase, decimal } from "./math";
import { InventoryError } from "./errors";

type Tx = Prisma.TransactionClient;
const inbound = new Set<StockMovementType>(["OPENING_STOCK", "GOODS_RECEIVED", "CUSTOMER_RETURN", "POSITIVE_ADJUSTMENT", "WAREHOUSE_TRANSFER_IN"]);
const outbound = new Set<StockMovementType>(["GOODS_DISPATCHED", "SUPPLIER_RETURN", "NEGATIVE_ADJUSTMENT", "DAMAGED_GOODS", "EXPIRED_GOODS", "WAREHOUSE_TRANSFER_OUT"]);

export function newReference(prefix: string) {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `${prefix}-${date}-${randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase()}`;
}

export async function runIdempotentOperation<T>(input: {
  key: string; userId: string; type: string; payload: unknown;
}, callback: (tx: Tx, operationId: string) => Promise<T>): Promise<{ result: T; replayed: boolean }> {
  if (input.key.length < 8 || input.key.length > 200) throw new InventoryError("IDEMPOTENCY_KEY_REQUIRED", "Provide an idempotency key between 8 and 200 characters.");
  const requestHash = createHash("sha256").update(canonicalHash(input.payload)).digest("hex");
  const prior = await prisma.inventoryOperation.findUnique({ where: { idempotencyKey: input.key } });
  if (prior) {
    if (prior.requestHash !== requestHash || prior.operationType !== input.type) throw new InventoryError("IDEMPOTENCY_CONFLICT", "This idempotency key was already used for a different request.", 409);
    return { result: prior.result as T, replayed: true };
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const result = await prisma.$transaction(async (tx) => {
        const operation = await tx.inventoryOperation.create({ data: { idempotencyKey: input.key, requestHash, operationType: input.type, result: {}, createdById: input.userId } });
        const operationResult = await callback(tx, operation.id);
        await tx.inventoryOperation.update({ where: { id: operation.id }, data: { result: operationResult as Prisma.InputJsonValue } });
        return operationResult;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 5000, timeout: 15000 });
      return { result, replayed: false };
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
      if (code === "P2034" && attempt < 3) continue;
      if (code === "P2002") {
        const concurrent = await prisma.inventoryOperation.findUnique({ where: { idempotencyKey: input.key } });
        if (concurrent) {
          if (concurrent.requestHash !== requestHash || concurrent.operationType !== input.type) throw new InventoryError("IDEMPOTENCY_CONFLICT", "This idempotency key was already used for a different request.", 409);
          return { result: concurrent.result as T, replayed: true };
        }
      }
      throw error;
    }
  }
  throw new InventoryError("STOCK_CONTENTION", "Stock changed during this operation. Please review quantities and retry.", 409);
}

export type MovementInput = {
  variantId: string; warehouseId: string; type: StockMovementType; quantity: string;
  createdById: string;
  packagingId?: string | null; batchId?: string | null;
  baseQuantityOverride?: string; enteredQuantityOverride?: string; conversionFactorOverride?: string; unitNameSnapshotOverride?: string; unitCostSnapshotOverride?: string | null; allowExpired?: boolean; directionOverride?: 1 | -1; reversalOfId?: string | null;
  batch?: { lotNumber: string; expiryDate?: Date | null; manufactureDate?: Date | null };
  purchaseCostPerPackage?: string | null; reason?: string; referenceType?: string; referenceId?: string;
  idempotencyKey?: string; occurredAt?: Date;
};

export async function applyStockMovement(tx: Tx, input: MovementInput) {
  const direction = input.type === "REVERSAL" ? input.directionOverride ?? 0 : inbound.has(input.type) ? 1 : outbound.has(input.type) ? -1 : 0;
  if (!direction) throw new InventoryError("INVALID_MOVEMENT_TYPE", "This movement type is not supported.");
  const variant = await tx.productVariant.findUnique({ where: { id: input.variantId }, include: { product: true, baseUnit: true } });
  if (!variant || !variant.active || variant.product.status !== "ACTIVE") throw new InventoryError("PRODUCT_UNAVAILABLE", "The selected product variant is unavailable.", 404);
  const warehouse = await tx.warehouse.findUnique({ where: { id: input.warehouseId } });
  if (!warehouse?.active) throw new InventoryError("WAREHOUSE_UNAVAILABLE", "The selected warehouse is inactive or does not exist.", 404);
  const packaging = input.packagingId ? await tx.productPackaging.findUnique({ where: { id: input.packagingId } }) : null;
  if (input.packagingId && (!packaging || !packaging.active || packaging.variantId !== variant.id)) throw new InventoryError("INVALID_PACKAGING", "The packaging unit does not belong to this product variant.");
  const factor = input.conversionFactorOverride ? new Prisma.Decimal(input.conversionFactorOverride) : packaging?.unitsPerPackage ?? new Prisma.Decimal(1);
  const converted = input.baseQuantityOverride ? null : convertToBase(input.quantity, factor, variant.countable);
  const enteredQuantity = input.enteredQuantityOverride !== undefined ? new Prisma.Decimal(input.enteredQuantityOverride) : converted!.enteredQuantity;
  const baseQuantity = input.baseQuantityOverride ? new Prisma.Decimal(input.baseQuantityOverride) : converted!.baseQuantity;
  if (baseQuantity.lte(0) || (variant.countable && !baseQuantity.isInteger())) throw new InventoryError("FRACTIONAL_ITEM", "Invalid base-unit quantity for this countable product.");
  if (input.purchaseCostPerPackage != null && new Prisma.Decimal(input.purchaseCostPerPackage).lt(0)) throw new InventoryError("INVALID_COST", "Purchase cost cannot be negative.");

  let batch = input.batchId ? await tx.inventoryBatch.findUnique({ where: { id: input.batchId } }) : null;
  if (input.batchId && !variant.trackBatch) throw new InventoryError("BATCH_NOT_ENABLED", "Batch selection is not configured for this variant.");
  if (input.batch && !variant.trackBatch) throw new InventoryError("BATCH_NOT_ENABLED", "Batch tracking is not configured for this variant.");
  if (input.batchId && (!batch || batch.variantId !== variant.id || batch.warehouseId !== warehouse.id)) throw new InventoryError("INVALID_BATCH", "The selected batch does not belong to this variant and warehouse.");
  if (direction > 0 && variant.trackBatch && input.batchId) {
    if (!batch || batch.status !== "ACTIVE") throw new InventoryError("BATCH_CLOSED", "The target batch is not active.");
  } else if (direction > 0 && variant.trackBatch) {
    const lotNumber = input.batch?.lotNumber.trim();
    if (!lotNumber) throw new InventoryError("BATCH_REQUIRED", "A lot number is required for this product.");
    batch = await tx.inventoryBatch.upsert({
      where: { variantId_warehouseId_lotNumber: { variantId: variant.id, warehouseId: warehouse.id, lotNumber } },
      create: { variantId: variant.id, warehouseId: warehouse.id, lotNumber, manufactureDate: input.batch?.manufactureDate ?? null, expiryDate: input.batch?.expiryDate ?? null, receivedQuantity: 0, remainingQuantity: 0, purchaseCostPerBase: input.purchaseCostPerPackage == null ? null : new Prisma.Decimal(input.purchaseCostPerPackage).div(factor) },
      update: {},
    });
    if (batch.status !== "ACTIVE") throw new InventoryError("BATCH_CLOSED", "This batch is no longer open for reception.");
    if (input.batch?.expiryDate && batch.expiryDate && input.batch.expiryDate.getTime() !== batch.expiryDate.getTime()) throw new InventoryError("BATCH_METADATA_CONFLICT", "The lot number already exists with a different expiry date.");
  } else if (direction < 0 && variant.trackBatch && !batch) {
    throw new InventoryError("BATCH_REQUIRED", "A batch must be selected for this stock dispatch.");
  }

  const balance = await tx.inventoryBalance.upsert({
    where: { variantId_warehouseId: { variantId: variant.id, warehouseId: warehouse.id } },
    create: { variantId: variant.id, warehouseId: warehouse.id }, update: {},
  });
  const delta = direction > 0 ? baseQuantity : baseQuantity.negated();
  const balanceAfter = balance.onHandQuantity.add(delta);
  if (balanceAfter.lt(0)) throw new InventoryError("INSUFFICIENT_STOCK", "This dispatch exceeds on-hand stock.", 409);
  const unitCost = input.unitCostSnapshotOverride !== undefined ? (input.unitCostSnapshotOverride === null ? null : new Prisma.Decimal(input.unitCostSnapshotOverride)) : direction > 0
    ? (input.purchaseCostPerPackage == null ? null : new Prisma.Decimal(input.purchaseCostPerPackage).div(factor))
    : (batch?.purchaseCostPerBase ?? balance.averageUnitCost);
  let unvaluedAfter = balance.unvaluedQuantity;
  let averageCostAfter = balance.averageUnitCost;
  if (direction > 0) {
    if (unitCost === null) unvaluedAfter = unvaluedAfter.add(baseQuantity);
    else {
      const rawPricedQuantity = balance.onHandQuantity.sub(balance.unvaluedQuantity);
      const pricedQuantity = rawPricedQuantity.lt(0) ? new Prisma.Decimal(0) : rawPricedQuantity;
      const weighted = pricedQuantity.isZero() || averageCostAfter === null
        ? unitCost
        : pricedQuantity.mul(averageCostAfter).add(baseQuantity.mul(unitCost)).div(pricedQuantity.add(baseQuantity));
      averageCostAfter = weighted;
    }
  } else if (unitCost === null) {
    unvaluedAfter = unvaluedAfter.sub(baseQuantity);
    if (unvaluedAfter.lt(0)) unvaluedAfter = new Prisma.Decimal(0);
  }
  unvaluedAfter = Prisma.Decimal.min(unvaluedAfter, balanceAfter);
  const updateBalance = await tx.inventoryBalance.updateMany({
    where: { id: balance.id, version: balance.version, onHandQuantity: balance.onHandQuantity },
    data: { onHandQuantity: balanceAfter, unvaluedQuantity: unvaluedAfter, averageUnitCost: averageCostAfter, version: { increment: 1 }, lastMovementAt: input.occurredAt ?? new Date() },
  });
  if (updateBalance.count !== 1) throw new InventoryError("CONCURRENT_STOCK_UPDATE", "Stock changed concurrently. Please reload and retry.", 409);

  let batchBefore: Prisma.Decimal | null = null;
  let batchAfter: Prisma.Decimal | null = null;
  if (batch) {
    batchBefore = batch.remainingQuantity;
    batchAfter = batchBefore.add(delta);
    if (batchAfter.lt(0)) throw new InventoryError("INSUFFICIENT_BATCH_STOCK", "The selected batch does not contain enough stock.", 409);
    if (direction < 0 && variant.trackExpiry && batch.expiryDate && batch.expiryDate <= new Date() && !input.allowExpired) throw new InventoryError("EXPIRED_BATCH", "Expired stock cannot be dispatched as saleable stock.", 409);
    const changed = await tx.inventoryBatch.updateMany({ where: { id: batch.id, remainingQuantity: batchBefore, status: "ACTIVE" }, data: { remainingQuantity: batchAfter, ...(direction > 0 ? { receivedQuantity: { increment: baseQuantity } } : {}) } });
    if (changed.count !== 1) throw new InventoryError("CONCURRENT_BATCH_UPDATE", "Batch stock changed concurrently. Please retry.", 409);
  }
  const movement = await tx.stockMovement.create({ data: {
    movementRef: newReference("STK"), idempotencyKey: input.idempotencyKey ?? null,
    variantId: variant.id, warehouseId: warehouse.id, batchId: batch?.id ?? null, packagingId: packaging?.id ?? null,
    type: input.type, direction, enteredQuantity, unitNameSnapshot: input.unitNameSnapshotOverride ?? packaging?.nameEn ?? variant.baseUnit.nameEn,
    conversionFactorSnapshot: factor, baseQuantity, balanceBefore: balance.onHandQuantity, balanceAfter, reversalOfId: input.reversalOfId ?? null,
    batchBalanceBefore: batchBefore, batchBalanceAfter: batchAfter, unitCostSnapshot: unitCost,
    reason: input.reason, referenceType: input.referenceType, referenceId: input.referenceId,
    createdById: input.createdById, occurredAt: input.occurredAt ?? new Date(),
  } });
  return { id: movement.id, reference: movement.movementRef, variantId: variant.id, warehouseId: warehouse.id, type: movement.type, enteredQuantity: enteredQuantity.toString(), baseQuantity: baseQuantity.toString(), balanceBefore: balance.onHandQuantity.toString(), balanceAfter: balanceAfter.toString(), batchId: batch?.id ?? null };
}

export async function allocateVariantBatches(tx: Tx, variantId: string, warehouseId: string, quantity: Prisma.Decimal) {
  const batches = await tx.inventoryBatch.findMany({ where: { variantId, warehouseId, status: "ACTIVE", OR: [{ expiryDate: null }, { expiryDate: { gt: new Date() } }] }, orderBy: [{ expiryDate: "asc" }, { receivedAt: "asc" }] });
  return allocateBatches(quantity, batches);
}

export async function postInventoryOperation(input: { key: string; userId: string; warehouseId: string; mode: "receive" | "dispatch"; reason: string; reference?: string; lines: { variantId: string; quantity: string; packagingId?: string; batchId?: string; batchNumber?: string; manufactureDate?: Date; expiryDate?: Date; purchaseCost?: string }[] }) {
  if (!input.lines.length || input.lines.length > 100) throw new InventoryError("INVALID_LINES", "Add between 1 and 100 inventory lines.");
  if (input.reason.trim().length < 3) throw new InventoryError("REASON_REQUIRED", "A reason is required.");
  const { result, replayed } = await runIdempotentOperation({ key: input.key, userId: input.userId, type: `inventory.${input.mode}`, payload: input }, async (tx) => {
    const warehouse = await tx.warehouse.findUnique({ where: { id: input.warehouseId } });
    if (!warehouse?.active) throw new InventoryError("WAREHOUSE_UNAVAILABLE", "Select an active warehouse.", 404);
    const movements = [];
    for (const [index, line] of input.lines.entries()) {
      const variant = await tx.productVariant.findUnique({ where: { id: line.variantId }, include: { product: true } });
      if (!variant || !variant.active || variant.product.status !== "ACTIVE") throw new InventoryError("PRODUCT_UNAVAILABLE", `Line ${index + 1}: product is inactive.`, 404);
      const common = { variantId: variant.id, warehouseId: warehouse.id, createdById: input.userId, packagingId: line.packagingId, reason: input.reason.trim(), referenceType: input.reference ? "external" : undefined, referenceId: input.reference, occurredAt: new Date() };
      const type: StockMovementType = input.mode === "receive" ? "GOODS_RECEIVED" : "GOODS_DISPATCHED";
      if (input.mode === "receive") {
        movements.push(await applyStockMovement(tx, { ...common, type, quantity: line.quantity, purchaseCostPerPackage: line.purchaseCost, batch: line.batchNumber ? { lotNumber: line.batchNumber.trim(), manufactureDate: line.manufactureDate, expiryDate: line.expiryDate } : undefined, idempotencyKey: `${input.key}:${index}:in` }));
      } else if (variant.trackBatch) {
        if (line.batchId) movements.push(await applyStockMovement(tx, { ...common, type, quantity: line.quantity, batchId: line.batchId, idempotencyKey: `${input.key}:${index}:${line.batchId}` }));
        else {
          const packaging = line.packagingId ? await tx.productPackaging.findUnique({ where: { id: line.packagingId } }) : null;
          const needed = decimal(line.quantity).mul(packaging?.unitsPerPackage ?? 1);
          const allocations = await allocateVariantBatches(tx, variant.id, warehouse.id, needed);
          for (const allocation of allocations) {
            const enteredQuantity = allocation.quantity.div(packaging?.unitsPerPackage ?? 1);
            movements.push(await applyStockMovement(tx, { ...common, type, quantity: enteredQuantity.toString(), batchId: allocation.batchId, idempotencyKey: `${input.key}:${index}:${allocation.batchId}` }));
          }
        }
      } else movements.push(await applyStockMovement(tx, { ...common, type, quantity: line.quantity, idempotencyKey: `${input.key}:${index}:out` }));
    }
    await tx.auditLog.create({ data: { userId: input.userId, action: `inventory.${input.mode}`, entity: "InventoryOperation", entityId: input.key, metadata: { warehouseId: input.warehouseId, reference: input.reference ?? null, lineCount: input.lines.length } } });
    return { mode: input.mode, warehouseId: input.warehouseId, movements };
  });
  return { ...result, replayed };
}
