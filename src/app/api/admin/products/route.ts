import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { productCreateSchema } from "@/features/catalogue/validation";
import { createProduct } from "@/features/catalogue/catalogue.service";

export async function GET(request: Request) {
  try {
    const userId = await requireApiPermission("products.view");
    const [canSeeCosts, canSeeNotes, canSeeInventory, canSeeWarehouses, canManagePricing] = await Promise.all([hasPermission(userId, "pricing.cost.view"), hasPermission(userId, "products.update"), hasPermission(userId, "inventory.view"), hasPermission(userId, "warehouses.view"), hasPermission(userId, "pricing.manage")]);
    const params = new URL(request.url).searchParams;
    const pageValue = Number(params.get("page") ?? "1"); const page = Number.isInteger(pageValue) && pageValue > 0 ? Math.min(pageValue, 10000) : 1;
    const pageSizeValue = Number(params.get("pageSize") ?? "25"); const pageSize = Number.isInteger(pageSizeValue) && pageSizeValue > 0 ? Math.min(pageSizeValue, 100) : 25;
    const query = params.get("q")?.trim().slice(0, 100);
    const where = { ...(params.get("status") && ["DRAFT", "ACTIVE", "ARCHIVED"].includes(params.get("status")!) ? { status: params.get("status") as "DRAFT" | "ACTIVE" | "ARCHIVED" } : {}), ...(params.get("categoryId") ? { categoryId: params.get("categoryId")! } : {}), ...(params.get("brandId") ? { brandId: params.get("brandId")! } : {}), ...(query ? { OR: [{ nameEn: { contains: query, mode: "insensitive" as const } }, { nameFr: { contains: query, mode: "insensitive" as const } }, { variants: { some: { OR: [{ sku: { contains: query, mode: "insensitive" as const } }, { barcode: { contains: query, mode: "insensitive" as const } }] } } }] } : {}) };
    const [total, products] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({ where, skip: (page - 1) * pageSize, take: pageSize, orderBy: [{ updatedAt: "desc" }, { nameEn: "asc" }], include: {
        category: { select: { id: true, nameEn: true, nameFr: true, slug: true } }, brand: { select: { id: true, name: true } }, images: { where: { isPrimary: true }, take: 1, select: { id: true, altTextEn: true, altTextFr: true } },
        variants: { where: { active: true }, include: { baseUnit: { select: { code: true, nameEn: true, nameFr: true } }, packagings: { where: { active: true }, include: { unit: { select: { code: true, nameEn: true, nameFr: true } } } }, balances: canSeeInventory ? { select: { onHandQuantity: true, reservedQuantity: true, unvaluedQuantity: true, averageUnitCost: canSeeCosts, ...(canSeeWarehouses ? { warehouseId: true } : {}) } } : false, prices: { where: { ...(canSeeCosts ? {} : canManagePricing ? { type: { not: "PURCHASE_COST" as const } } : { type: { in: ["RETAIL", "WHOLESALE"] as const } }), effectiveFrom: { lte: new Date() }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }, orderBy: { effectiveFrom: "desc" } } } },
      } }),
    ]);
    const items = products.map(({ internalNotes, ...product }) => ({ ...product, internalNotes: canSeeNotes ? internalNotes : null }));
    return Response.json({ items, total, page, pageSize, canSeeCosts });
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request) {
  let userId: string; try { userId = await requireApiPermission("products.create"); } catch (error) { return apiError(error); }
  let body: unknown; try { body = await request.json(); } catch { return jsonBodyError(); }
  const parsed = productCreateSchema.safeParse(body); if (!parsed.success) return Response.json({ error: "Invalid product information.", issues: parsed.error.flatten() }, { status: 400 });
  try {
    if (parsed.data.variants.some((variant) => variant.prices.some((price) => price.type === "PURCHASE_COST") || variant.packaging.some((packageOption) => packageOption.prices.some((price) => price.type === "PURCHASE_COST"))) && !(await hasPermission(userId, "pricing.cost.manage"))) return Response.json({ error: "You cannot enter purchase costs.", code: "FORBIDDEN" }, { status: 403 });
    const product = await createProduct(userId, parsed.data);
    await prisma.auditLog.create({ data: { userId, action: "product.created", entity: "Product", entityId: product.id, metadata: { variantCount: product.variants.length } } });
    return Response.json(product, { status: 201 });
  } catch (error) { return apiError(error); }
}
