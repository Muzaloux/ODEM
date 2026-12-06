import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { resolveCustomerPrice } from "@/features/crm/crm.service";
import { AddToBasketButton } from "@/components/add-to-basket-button";
import { productImageSrc } from "@/lib/product-image";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function CustomerProductDetailPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const [{ locale, slug }, session] = await Promise.all([params, auth()]);
  if (!session?.user?.customerId) redirect(`/${locale}/portal/status`);
  const product = await prisma.product.findFirst({ where: { slug, status: "ACTIVE", publication: "PUBLISHED", category: { active: true } }, include: { brand: { select: { name: true } }, category: { select: { nameEn: true, nameFr: true } }, images: { orderBy: { sortOrder: "asc" }, select: { id: true, storageKey: true, altTextEn: true, altTextFr: true } }, variants: { where: { active: true }, orderBy: { isDefault: "desc" }, include: { baseUnit: { select: { nameEn: true, nameFr: true } }, packagings: { where: { active: true }, orderBy: { unitsPerPackage: "asc" }, include: { unit: { select: { nameEn: true, nameFr: true } } } } } } } });
  if (!product) notFound();
  const fr = locale === "fr"; const name = fr ? product.nameFr ?? product.nameEn : product.nameEn; const image = product.images[0];
  const pricedVariants = await Promise.all(product.variants.map(async (variant) => {
    const options = await Promise.all([null, ...variant.packagings].map(async (packaging) => {
      const price = await resolveCustomerPrice({ customerId: session.user.customerId!, variantId: variant.id, packagingId: packaging?.id, quantity: variant.minimumSellingQuantity.toString() }).then((resolved) => ({ amount: resolved.amount, currency: resolved.currency })).catch(() => null);
      return { packaging, price };
    }));
    return { variant, options };
  }));
  return <div className="container portal-page"><nav className="portal-breadcrumb"><Link href={`/${locale}/portal/products`}>{fr ? "Catalogue" : "Catalogue"}</Link><span>/</span><span>{name}</span></nav><div className="portal-product-detail"><div className="portal-detail-gallery"><div className="portal-detail-main-image">{image ? <Image src={productImageSrc(image.storageKey)} unoptimized alt={(fr ? image.altTextFr : image.altTextEn) || name} fill priority sizes="(max-width:800px) 100vw, 46vw" /> : <span>{name.slice(0, 1)}</span>}</div>{product.images.length > 1 ? <div className="portal-detail-thumbs">{product.images.slice(1, 5).map((item) => <div key={item.id}>{<Image src={productImageSrc(item.storageKey)} unoptimized alt={(fr ? item.altTextFr : item.altTextEn) || name} fill sizes="100px" />}</div>)}</div> : null}</div><div className="portal-detail-copy"><p className="eyebrow">{product.brand?.name ?? (fr ? product.category.nameFr : product.category.nameEn)}</p><h1>{name}</h1><p className="portal-detail-category">{fr ? product.category.nameFr : product.category.nameEn}{product.countryOfOrigin ? ` · ${product.countryOfOrigin}` : ""}</p><p className="portal-detail-description">{fr ? product.descriptionFr ?? product.descriptionEn ?? "" : product.descriptionEn ?? ""}</p>
      {pricedVariants.map(({ variant, options }) => <section className="portal-variant-panel" key={variant.id}><div><strong>{fr ? variant.nameFr ?? variant.nameEn ?? "Format" : variant.nameEn ?? "Format"}</strong><span>{fr ? variant.baseUnit.nameFr : variant.baseUnit.nameEn}</span></div><div className="portal-variant-buy-options">{options.map(({ packaging, price }) => <div className="portal-variant-buy-option" key={packaging?.id ?? "unit"}><div><span>{packaging ? `${fr ? packaging.nameFr : packaging.nameEn} · ${packaging.unitsPerPackage.toString()} ${fr ? packaging.unit.nameFr : packaging.unit.nameEn}` : (fr ? "À l’unité" : "Single item")}</span><strong>{price ? new Intl.NumberFormat(fr ? "fr-CM" : "en-CM", { style: "currency", currency: price.currency, maximumFractionDigits: 0 }).format(Number(price.amount)) : (fr ? "Prix sur demande" : "Price on request")}</strong></div><AddToBasketButton variantId={variant.id} packagingId={packaging?.id} locale={locale} quantity={variant.minimumSellingQuantity.toString()}/></div>)}</div></section>)}
      <p className="portal-price-note">{fr ? "Les quantités et conditions finales sont confirmées dans le devis. L’ajout au panier ne réserve pas de stock." : "Final quantities and terms are confirmed in the quotation. Adding to the basket does not reserve stock."}</p><Link className="portal-basket-cta" href={`/${locale}/portal/quotation-basket`}>{fr ? "Voir le panier de devis →" : "View quotation basket →"}</Link></div></div></div>;
}
