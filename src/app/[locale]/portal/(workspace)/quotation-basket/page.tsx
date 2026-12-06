import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { QuotationBasket } from "@/components/quotation-basket";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function QuotationBasketPage({ params }: { params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user?.portalAccountId) redirect(`/${locale}/login`);
  const items = await prisma.quotationBasketItem.findMany({
    where: {
      accountId: session.user.portalAccountId,
      variant: {
        active: true,
        product: {
          status: "ACTIVE",
          publication: "PUBLISHED",
          category: { active: true },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
    include: {
      variant: {
        include: {
          product: {
            select: {
              slug: true,
              nameEn: true,
              nameFr: true,
              brand: { select: { name: true } },
              images: {
                where: { isPrimary: true },
                take: 1,
                select: { storageKey: true, altTextEn: true, altTextFr: true },
              },
            },
          },
          baseUnit: { select: { nameEn: true, nameFr: true } },
        },
      },
      packaging: {
        select: { id: true, nameEn: true, nameFr: true, unitsPerPackage: true },
      },
    },
  });
  return <div className="container portal-page"><QuotationBasket locale={locale} items={items.map((item) => ({ id: item.id, quantity: item.quantity.toString(), variantId: item.variantId, packagingId: item.packagingId, product: item.variant.product, variant: { nameEn: item.variant.nameEn, nameFr: item.variant.nameFr, unitEn: item.variant.baseUnit.nameEn, unitFr: item.variant.baseUnit.nameFr }, packaging: item.packaging ? { id: item.packaging.id, nameEn: item.packaging.nameEn, nameFr: item.packaging.nameFr, unitsPerPackage: item.packaging.unitsPerPackage.toString() } : null }))}/></div>;
}
