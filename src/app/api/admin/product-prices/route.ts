import { prisma } from "@/lib/prisma";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { setPrice } from "@/features/catalogue/catalogue.service";
import { hasPermission } from "@/lib/permissions";
import { InventoryError } from "@/features/inventory/errors";

export async function POST(request: Request) {
  let userId: string;
  try { userId = await requireApiPermission("pricing.manage"); } catch (error) { return apiError(error); }
  let body: unknown;
  try { body = await request.json(); } catch { return jsonBodyError(); }
  try {
    if (body && typeof body === "object" && "type" in body && body.type === "PURCHASE_COST" && !(await hasPermission(userId, "pricing.cost.manage"))) {
      throw new InventoryError("FORBIDDEN", "You do not have permission to manage purchase costs.", 403);
    }
    const price = await setPrice(userId, body);
    await prisma.auditLog.create({ data: { userId, action: "product.price_set", entity: "ProductVariant", entityId: String(body && typeof body === "object" && "variantId" in body ? body.variantId : ""), metadata: { type: price.type, currency: price.currency } } });
    return Response.json(price, { status: 201 });
  } catch (error) { return apiError(error); }
}
