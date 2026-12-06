import { StockMovementType } from "@/generated/prisma/client";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { hasPermission } from "@/lib/permissions";
import { newReference, applyStockMovement, runIdempotentOperation } from "@/features/inventory/inventory.service";
import { receptionSchema } from "@/features/inventory/validation";
export async function POST(request: Request) {
  let userId: string; try { userId = await requireApiPermission("inventory.receive"); } catch (error) { return apiError(error); }
  let body: unknown; try { body = await request.json(); } catch { return jsonBodyError(); }
  const parsed = receptionSchema.safeParse(body); if (!parsed.success) return Response.json({ error: "Invalid reception information.", issues: parsed.error.flatten() }, { status: 400 });
  if (parsed.data.items.some((item) => item.purchaseCostPerPackage !== undefined) && !(await hasPermission(userId, "pricing.cost.manage"))) return Response.json({ error: "You do not have permission to enter purchase costs.", code: "FORBIDDEN" }, { status: 403 });
  const key = request.headers.get("idempotency-key"); if (!key) return Response.json({ error: "Idempotency-Key header is required." }, { status: 400 });
  try {
    const operation = await runIdempotentOperation({ key, userId, type: "stock.reception", payload: parsed.data }, async (tx, operationId) => {
      const reference = newReference("REC"); const movements = [];
      for (let i = 0; i < parsed.data.items.length; i++) {
        const item = parsed.data.items[i];
        movements.push(await applyStockMovement(tx, { variantId: item.variantId, warehouseId: parsed.data.warehouseId, type: StockMovementType.GOODS_RECEIVED, quantity: item.quantity, packagingId: item.packagingId, batch: item.batch, purchaseCostPerPackage: item.purchaseCostPerPackage, reason: parsed.data.notes || "Goods reception", referenceType: "RECEPTION", referenceId: reference, idempotencyKey: `${operationId}-${i}`, createdById: userId, occurredAt: parsed.data.receivedAt }));
      }
      await tx.auditLog.create({ data: { userId, action: "inventory.reception", entity: "StockMovement", entityId: reference, metadata: { lineCount: movements.length, warehouseId: parsed.data.warehouseId, supplierReference: parsed.data.supplierReference ?? null } } });
      return { reference, supplierReference: parsed.data.supplierReference ?? null, movementCount: movements.length, movements };
    });
    return Response.json({ ...operation.result, replayed: operation.replayed }, { status: operation.replayed ? 200 : 201 });
  } catch (error) { return apiError(error); }
}
