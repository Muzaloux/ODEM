import Image from "next/image";
import { productImageSrc } from "@/lib/product-image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { auth } from "@/auth";
import { ProductPackagingForm } from "@/components/product-packaging-form";
import { ProductEditForm } from "@/components/product-edit-form";
import { prisma } from "@/lib/prisma";
import { hasPermission, requirePermission } from "@/lib/permissions";

export default async function ProductEditPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const session = await auth();
  if (!session?.user) redirect("/" + locale + "/admin/login");
  await requirePermission(session.user.id, "products.view");
  const canEdit = await hasPermission(session.user.id, "products.update");
  const [canManagePricing, canManageCosts, canSeeCosts, canSeePrices, canSeeInventory] = await Promise.all([
    hasPermission(session.user.id, "pricing.manage"),
    hasPermission(session.user.id, "pricing.cost.manage"),
    hasPermission(session.user.id, "pricing.cost.view"),
    hasPermission(session.user.id, "pricing.view"),
    hasPermission(session.user.id, "inventory.view"),
  ]);
  const canDisplayCosts = canManageCosts || canSeeCosts;
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      category: { select: { nameEn: true, nameFr: true } },
      brand: { select: { name: true } },
      images: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      variants: {
        include: {
          balances: { where: canSeeInventory ? undefined : { id: { in: [] } }, select: { onHandQuantity: true, reservedQuantity: true } },
          packagings: { include: { unit: { select: { code: true } } } },
          baseUnit: { select: { code: true, nameEn: true, nameFr: true } },
          prices: {
            where: {
              OR: [
                ...(canSeePrices || canManagePricing ? [{ type: { not: "PURCHASE_COST" as const } }] : []),
                ...(canDisplayCosts ? [{ type: "PURCHASE_COST" as const }] : []),
              ],
              AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }],
              effectiveFrom: { lte: new Date() },
            },
            orderBy: { effectiveFrom: "desc" },
            select: { id: true, type: true, amount: true, currency: true, minimumQuantity: true, expiresAt: true },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!product) notFound();
  const fr = locale === "fr";
  const name = fr ? product.nameFr || product.nameEn : product.nameEn;
  const image = product.images.find((item) => item.isPrimary) ?? product.images[0];
  const overview = <section className="panel employee-product-detail">
    {image && <Image src={productImageSrc(image.storageKey)} unoptimized alt="" width={160} height={160} />}
    <div><p>{[product.brand?.name, fr ? product.category.nameFr : product.category.nameEn, product.publication, product.status].filter(Boolean).join(" · ")}</p>
      <p>{fr ? product.descriptionFr || product.descriptionEn : product.descriptionEn}</p>
      <ul>{product.variants.map((variant) => {
        const bestPrices = ["RETAIL", "WHOLESALE"].flatMap((type) => variant.prices.find((price) => price.type === type) ?? []);
        const stock = variant.balances.reduce((total, balance) => total.add(balance.onHandQuantity.sub(balance.reservedQuantity)), new Prisma.Decimal(0));
        return <li key={variant.id}>
          {(fr ? variant.nameFr || variant.nameEn : variant.nameEn) || name} · {variant.sku ?? "—"}{variant.barcode ? " · " + variant.barcode : ""}
          {bestPrices.map((price) => <p key={price.id}>{price.type === "RETAIL" ? (fr ? "Détail" : "Retail") : (fr ? "Gros" : "Wholesale")} · {price.amount.toString()} {price.currency}</p>)}
          {canSeeInventory && <p>{fr ? "Disponible en entrepôt" : "Available at warehouses"} · {stock.toString()}</p>}
        </li>;
      })}</ul>
    </div>
  </section>;
  if (!canEdit) return <><Link href={`/${locale}/admin/products`}>{fr ? "Retour aux produits" : "Back to products"}</Link><h1>{name}</h1>{overview}</>;

  const [categories, brands, units, canPublish, canArchive] = await Promise.all([
    prisma.productCategory.findMany({ where: { OR: [{ active: true }, { id: product.categoryId }] }, orderBy: [{ displayOrder: "asc" }, { nameEn: "asc" }], select: { id: true, nameEn: true, nameFr: true } }),
    prisma.brand.findMany({ where: { OR: [{ active: true }, ...(product.brandId ? [{ id: product.brandId }] : [])] }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.measurementUnit.findMany({ where: { active: true }, orderBy: { nameEn: "asc" }, select: { id: true, code: true, nameEn: true, nameFr: true } }),
    hasPermission(session.user.id, "products.publish"),
    hasPermission(session.user.id, "products.archive"),
  ]);
  const formProduct = {
    id: product.id,
    nameEn: product.nameEn,
    nameFr: product.nameFr,
    slug: product.slug,
    descriptionEn: product.descriptionEn,
    descriptionFr: product.descriptionFr,
    internalNotes: product.internalNotes,
    categoryId: product.categoryId,
    brandId: product.brandId,
    status: product.status,
    publication: product.publication,
    publiclyVisible: product.publiclyVisible,
    publicPriceEnabled: product.publicPriceEnabled,
    publicAvailabilityEnabled: product.publicAvailabilityEnabled,
    countryOfOrigin: product.countryOfOrigin,
    taxClassification: product.taxClassification,
    weightKg: product.weightKg?.toString() ?? null,
    lengthCm: product.lengthCm?.toString() ?? null,
    widthCm: product.widthCm?.toString() ?? null,
    heightCm: product.heightCm?.toString() ?? null,
    images: product.images.map(({ id: imageId, storageKey, altTextEn, altTextFr, mimeType, isPrimary }) => ({ id: imageId, storageKey, altTextEn, altTextFr, mimeType, isPrimary })),
    variants: product.variants.map((variant) => ({
      id: variant.id,
      nameEn: variant.nameEn,
      nameFr: variant.nameFr,
      sku: variant.sku,
      barcode: variant.barcode,
      baseUnitCode: variant.baseUnit.code,
      countable: variant.countable,
      trackBatch: variant.trackBatch,
      trackExpiry: variant.trackExpiry,
      minimumStock: variant.minimumStock.toString(),
      minimumSellingQuantity: variant.minimumSellingQuantity.toString(),
      active: variant.active,
      prices: variant.prices.map((price) => ({
        id: price.id,
        type: price.type,
        amount: price.amount.toString(),
        currency: price.currency,
        minimumQuantity: price.minimumQuantity.toString(),
        expiresAt: price.expiresAt?.toISOString() ?? null,
      })),
    })),
  };
  return <>
    <p><Link href={"/" + locale + "/admin/products"}>{fr ? "← Retour aux produits" : "← Back to products"}</Link></p>
    <p className="muted">{fr ? "Catalogue / Modifier le produit" : "Catalogue / Edit product"}</p>
    <h1>{fr ? "Modifier " + (product.nameFr ?? product.nameEn) : "Edit " + product.nameEn}</h1>
    {overview}
    <nav className="document-tabs" aria-label={fr ? "Sections du produit" : "Product sections"}>
      <Link href="#product-editor">{fr ? "Informations" : "Details"}</Link>
      <Link href="#product-variants">{fr ? "Variantes" : "Variants"}</Link>
      <Link href="#product-packaging">{fr ? "Conditionnement" : "Packaging"}</Link>
      <Link href="#product-images">Images</Link>
    </nav>
    <ProductEditForm product={formProduct} categories={categories} brands={brands.map((brand) => ({ id: brand.id, nameEn: brand.name, nameFr: brand.name }))} units={units} locale={locale} canPublish={canPublish} canArchive={canArchive} canManagePricing={canManagePricing} canManageCosts={canManageCosts} />
    <section id="product-packaging" className="panel">
      <h2>{fr ? "Conditionnement" : "Packaging"}</h2>
      {product.variants.map((variant) => <section key={variant.id}>
        <h3>{(fr ? variant.nameFr || variant.nameEn : variant.nameEn) || variant.sku || name}</h3>
        {variant.packagings.map((pack) => <ProductPackagingForm key={pack.id} locale={locale} variantId={variant.id} units={units}
          item={{ id: pack.id, nameEn: pack.nameEn, nameFr: pack.nameFr, unitCode: pack.unit.code, factor: pack.unitsPerPackage.toString(), barcode: pack.barcode, active: pack.active }} />)}
        {variant.active && <ProductPackagingForm locale={locale} variantId={variant.id} units={units} />}
      </section>)}
    </section>
  </>;
}
