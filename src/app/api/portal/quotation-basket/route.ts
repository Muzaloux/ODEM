import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { customerApiError, requirePortalAccount } from "@/lib/customer-portal";

const itemSchema = z.object({ variantId: z.string().min(1), packagingId: z.string().min(1).optional().nullable(), quantity: z.string().regex(/^\d+(?:\.\d{1,4})?$/).max(32) });

export async function GET() {
  try {
    const { account } = await requirePortalAccount({ approved: true });
    const items = await prisma.quotationBasketItem.findMany({
      where: { accountId: account.id, variant: { active: true, product: { status: "ACTIVE", publication: "PUBLISHED", publiclyVisible: true } } },
      orderBy: { updatedAt: "desc" },
      include: {
        variant: {
          include: {
            product: {
              select: {
                id: true,
                slug: true,
                nameEn: true,
                nameFr: true,
                brand: { select: { name: true } },
                images: { where: { isPrimary: true }, take: 1, select: { storageKey: true, altTextEn: true, altTextFr: true } },
              },
            },
            baseUnit: { select: { nameEn: true, nameFr: true } },
          },
        },
        packaging: { select: { id: true, nameEn: true, nameFr: true, unitsPerPackage: true } },
      },
    });
    return Response.json({ items: items.map((item) => ({ id: item.id, quantity: item.quantity.toString(), variantId: item.variantId, packagingId: item.packagingId, product: item.variant.product, variant: { nameEn: item.variant.nameEn, nameFr: item.variant.nameFr, unitEn: item.variant.baseUnit.nameEn, unitFr: item.variant.baseUnit.nameFr }, packaging: item.packaging ? { id: item.packaging.id, nameEn: item.packaging.nameEn, nameFr: item.packaging.nameFr, unitsPerPackage: item.packaging.unitsPerPackage.toString() } : null })) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return customerApiError(error); }
}

export async function POST(request: Request) {
  try {
    const { account } = await requirePortalAccount({ approved: true });
    let raw: unknown; try { raw = await request.json(); } catch { return Response.json({ error: "Invalid item details." }, { status: 400 }); }
    const parsed = itemSchema.safeParse(raw); if (!parsed.success) return Response.json({ error: "Choose a valid product and quantity." }, { status: 400 });
    const quantity = new Prisma.Decimal(parsed.data.quantity);
    if (!quantity.gt(0) || quantity.gt(1_000_000)) return Response.json({ error: "Quantity is outside the permitted range." }, { status: 400 });
    const variant = await prisma.productVariant.findFirst({ where: { id: parsed.data.variantId, active: true, product: { status: "ACTIVE", publication: "PUBLISHED", publiclyVisible: true }, ...(parsed.data.packagingId ? { packagings: { some: { id: parsed.data.packagingId, active: true } } } : {}) }, select: { id: true, minimumSellingQuantity: true } });
    if (!variant || quantity.lt(variant.minimumSellingQuantity)) return Response.json({ error: "This product option or quantity is unavailable." }, { status: 404 });
    const lockKey = `basket:${account.id}:${variant.id}:${parsed.data.packagingId ?? "unit"}`;
    const item = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey})::bigint)`;
      const where = { accountId: account.id, variantId: variant.id, packagingId: parsed.data.packagingId ?? null };
      const existing = await tx.quotationBasketItem.findFirst({ where });
      if (existing) return tx.quotationBasketItem.update({ where: { id: existing.id }, data: { quantity } });
      return tx.quotationBasketItem.create({ data: { ...where, quantity } });
    }, { isolationLevel: "Serializable" });
    return Response.json({ id: item.id, quantity: item.quantity.toString() }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return customerApiError(error); }
}
