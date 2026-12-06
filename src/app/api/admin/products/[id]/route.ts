import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { productUpdateSchema } from "@/features/catalogue/validation";
import { archiveProduct, updateProduct } from "@/features/catalogue/catalogue.service";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireApiPermission("products.view"); const { id } = await params;
    const [canSeeCosts, canSeeNotes, canSeeInventory, canSeeWarehouses, canManagePricing, canSeePriceHistory] = await Promise.all([hasPermission(userId, "pricing.cost.view"), hasPermission(userId, "products.update"), hasPermission(userId, "inventory.view"), hasPermission(userId, "warehouses.view"), hasPermission(userId, "pricing.manage"), hasPermission(userId, "pricing.history.view")]);
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        brand: true,
        images: { orderBy: { sortOrder: "asc" } },
        variants: {
          orderBy: { createdAt: "asc" },
          include: {
            baseUnit: true,
            packagings: { include: { unit: true }, orderBy: { createdAt: "asc" } },
            prices: { where: canSeeCosts ? {} : canManagePricing ? { type: { not: "PURCHASE_COST" } } : { type: { in: ["RETAIL", "WHOLESALE"] } }, orderBy: { effectiveFrom: "desc" } },
            balances: canSeeInventory ? { select: { onHandQuantity: true, reservedQuantity: true, unvaluedQuantity: true, averageUnitCost: canSeeCosts, ...(canSeeWarehouses ? { warehouse: { select: { id: true, name: true, code: true } } } : {}) } } : false,
            priceHistory: canSeeCosts && canSeePriceHistory ? { orderBy: { createdAt: "desc" }, take: 100 } : false,
          },
        },
      },
    });
    if (!product) return Response.json({ error: "Product not found." }, { status: 404 });
    const { internalNotes, ...safe } = product;
    return Response.json({ ...safe, internalNotes: canSeeNotes ? internalNotes : null, canSeeCosts });
  } catch (error) { return apiError(error); }
}
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let userId: string; try { userId = await requireApiPermission("products.update"); } catch (error) { return apiError(error); }
  let body: unknown; try { body = await request.json(); } catch { return jsonBodyError(); }
  const parsed = productUpdateSchema.safeParse(body); if (!parsed.success) return Response.json({ error: "Invalid product information.", issues: parsed.error.flatten() }, { status: 400 });
  const { id } = await params;
  try {
    if (parsed.data.publication === "PUBLISHED" || parsed.data.publiclyVisible === true) { if (!(await hasPermission(userId, "products.publish"))) return Response.json({ error: "You cannot publish products.", code: "FORBIDDEN" }, { status: 403 }); }
    const product = await updateProduct(userId, id, parsed.data);
    await prisma.auditLog.create({ data: { userId, action: parsed.data.publication === "PUBLISHED" ? "product.published" : "product.updated", entity: "Product", entityId: id, metadata: { fields: Object.keys(parsed.data).join(",") } } });
    return Response.json(product);
  } catch (error) { return apiError(error); }
}
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  let userId: string; try { userId = await requireApiPermission("products.archive"); } catch (error) { return apiError(error); }
  const { id } = await params;
  try { const result = await archiveProduct(userId, id); await prisma.auditLog.create({ data: { userId, action: "product.archived", entity: "Product", entityId: id, metadata: { movementCount: result.historicalMovements } } }); return Response.json(result); } catch (error) { return apiError(error); }
}
