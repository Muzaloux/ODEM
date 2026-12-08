import { prisma } from "@/lib/prisma";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { updateVariant } from "@/features/catalogue/catalogue.service";
import { InventoryError } from "@/features/inventory/errors";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; variantId: string }> }) {
  let userId: string;
  try { userId = await requireApiPermission("products.update"); } catch (error) { return apiError(error); }
  let body: unknown;
  try { body = await request.json(); } catch { return jsonBodyError(); }
  const { id, variantId } = await params;
  try {
    const existing = await prisma.productVariant.findFirst({ where: { id: variantId, productId: id }, select: { id: true } });
    if (!existing) throw new InventoryError("VARIANT_NOT_FOUND", "Product variant not found.", 404);
    const variant = await updateVariant(variantId, body);
    await prisma.auditLog.create({ data: { userId, action: "product.variant_updated", entity: "Product", entityId: id, metadata: { variantId } } });
    return Response.json(variant);
  } catch (error) { return apiError(error); }
}
