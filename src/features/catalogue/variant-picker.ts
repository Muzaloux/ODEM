import { prisma } from "@/lib/prisma";

export type PickerVariant = {
  id: string; label: string; sku: string | null; barcode: string | null;
  batch: boolean; expiry: boolean; packages: { id: string; label: string }[];
};

export async function pickerVariants(locale: string, query = "", id?: string): Promise<PickerVariant[]> {
  const contains = { contains: query, mode: "insensitive" as const };
  const variants = await prisma.productVariant.findMany({
    where: {
      active: true, product: { status: "ACTIVE" },
      ...(id ? { id } : query ? { OR: [
        { nameEn: contains }, { nameFr: contains }, { sku: contains }, { barcode: contains },
        { packagings: { some: { active: true, barcode: contains } } },
        { product: { OR: [{ nameEn: contains }, { nameFr: contains }, { category: { OR: [{ nameEn: contains }, { nameFr: contains }] } }] } },
      ] } : {}),
    },
    orderBy: [{ product: { nameEn: "asc" } }, { id: "asc" }],
    take: 30,
    select: {
      id: true, nameEn: true, nameFr: true, sku: true, barcode: true, trackBatch: true, trackExpiry: true,
      product: { select: { nameEn: true, nameFr: true } },
      packagings: { where: { active: true }, select: { id: true, nameEn: true, nameFr: true } },
    },
  });
  const fr = locale === "fr";
  return variants.map((item) => ({
    id: item.id, sku: item.sku, barcode: item.barcode, batch: item.trackBatch, expiry: item.trackExpiry,
    label: [fr ? item.product.nameFr || item.product.nameEn : item.product.nameEn, fr ? item.nameFr || item.nameEn : item.nameEn].filter(Boolean).join(" · "),
    packages: item.packagings.map((pack) => ({ id: pack.id, label: fr ? pack.nameFr || pack.nameEn : pack.nameEn })),
  }));
}
