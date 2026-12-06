import { prisma } from "@/lib/prisma";
import { resolveCustomerPrice } from "@/features/crm/crm.service";
import { customerApiError, requirePortalAccount } from "@/lib/customer-portal";
import { productImageSrc } from "@/lib/product-image";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { customer } = await requirePortalAccount({ approved: true });
    if (!customer) return Response.json({ error: "An approved business account is required." }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
    const url = new URL(request.url);
    const locale = url.searchParams.get("locale") === "fr" ? "fr" : "en";
    const search = url.searchParams.get("q")?.trim().slice(0, 100);
    const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
    const take = Math.min(50, Math.max(1, Number.parseInt(url.searchParams.get("limit") ?? "24", 10) || 24));
    const where = {
      status: "ACTIVE" as const,
      publication: "PUBLISHED" as const,
      category: { active: true },
      ...(search
        ? {
            OR: [
              { nameEn: { contains: search, mode: "insensitive" as const } },
              { nameFr: { contains: search, mode: "insensitive" as const } },
              { descriptionEn: { contains: search, mode: "insensitive" as const } },
              { descriptionFr: { contains: search, mode: "insensitive" as const } },
              { brand: { name: { contains: search, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };
    const [total, products] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({ where, orderBy: [{ nameEn: "asc" }], skip: (page - 1) * take, take, select: {
        id: true, slug: true, nameEn: true, nameFr: true, descriptionEn: true, descriptionFr: true, countryOfOrigin: true, weightKg: true, brand: { select: { name: true } }, category: { select: { nameEn: true, nameFr: true } },
        images: { where: { isPrimary: true }, take: 1, select: { storageKey: true, altTextEn: true, altTextFr: true } },
        variants: { where: { active: true }, orderBy: { isDefault: "desc" }, select: { id: true, nameEn: true, nameFr: true, minimumSellingQuantity: true, baseUnit: { select: { nameEn: true, nameFr: true } }, packagings: { where: { active: true }, select: { id: true, nameEn: true, nameFr: true, unitsPerPackage: true } }, batches: { where: { status: "ACTIVE", warehouse: { active: true }, OR: [{ expiryDate: null }, { expiryDate: { gt: new Date() } }] }, select: { remainingQuantity: true } }, balances: { where: { warehouse: { active: true } }, select: { onHandQuantity: true, reservedQuantity: true } } } },
      } }),
    ]);
    const items = await Promise.all(products.map(async (product) => ({
      id: product.id, slug: product.slug,
      name: locale === "fr" ? product.nameFr ?? product.nameEn : product.nameEn,
      description: locale === "fr" ? product.descriptionFr ?? product.descriptionEn : product.descriptionEn,
      countryOfOrigin: product.countryOfOrigin,
      weightKg: product.weightKg?.toString() ?? null,
      brand: product.brand?.name ?? null,
      category: locale === "fr" ? product.category.nameFr : product.category.nameEn,
      images: product.images.map((image) => ({ ...image, storageKey: productImageSrc(image.storageKey), altText: locale === "fr" ? image.altTextFr : image.altTextEn })),
      variants: await Promise.all(product.variants.map(async (variant) => {
        const stock = variant.batches.length ? variant.batches.some((batch) => batch.remainingQuantity.gt(0)) : variant.balances.some((balance) => balance.onHandQuantity.sub(balance.reservedQuantity).gt(0));
        const packaging = await Promise.all([null, ...variant.packagings].map(async (item) => {
          const price = await resolveCustomerPrice({ customerId: customer.id, variantId: variant.id, packagingId: item?.id, quantity: variant.minimumSellingQuantity.toString() }).then((resolved) => ({ amount: resolved.amount, currency: resolved.currency })).catch(() => null);
          return { id: item?.id ?? null, name: item ? (locale === "fr" ? item.nameFr : item.nameEn) : (locale === "fr" ? "À l’unité" : "Single item"), unitsPerPackage: item?.unitsPerPackage.toString() ?? "1", price };
        }));
        return { id: variant.id, name: locale === "fr" ? variant.nameFr ?? variant.nameEn : variant.nameEn, unit: locale === "fr" ? variant.baseUnit.nameFr : variant.baseUnit.nameEn, minimumQuantity: variant.minimumSellingQuantity.toString(), available: stock, packaging };
      })),
    })));
    return Response.json({ items, page, limit: take, total, pages: Math.ceil(total / take) }, { headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
  } catch (error) { return customerApiError(error); }
}
