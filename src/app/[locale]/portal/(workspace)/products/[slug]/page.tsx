import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { AddToBasketButton } from "@/components/add-to-basket-button";
import { productImageSrc } from "@/lib/product-image";
import { wholesaleMarketEstimates } from "@/lib/wholesale-market-estimates";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function CustomerProductDetailPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const [{ locale, slug }, session] = await Promise.all([params, auth()]);
  if (!session?.user?.customerId) redirect(`/${locale}/portal/status`);
  const product = await prisma.product.findFirst({ where: { slug, status: "ACTIVE", publication: "PUBLISHED", category: { active: true } }, include: { brand: { select: { name: true } }, category: { select: { nameEn: true, nameFr: true } }, images: { where: { reuseStatus: "PERMITTED" }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], select: { id: true, storageKey: true, altTextEn: true, altTextFr: true, imageType: true, packagingId: true } }, variants: { where: { active: true }, orderBy: { isDefault: "desc" }, include: { baseUnit: { select: { nameEn: true, nameFr: true } }, packagings: { where: { active: true }, orderBy: { unitsPerPackage: "asc" }, include: { unit: { select: { nameEn: true, nameFr: true } } } }, prices: { where: { type: "WHOLESALE", currency: "XAF", effectiveFrom: { lte: new Date() }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }, orderBy: { effectiveFrom: "desc" }, select: { packagingId: true, amount: true, currency: true, minimumQuantity: true } } } } } });
  if (!product) notFound();
  const fr = locale === "fr"; const name = fr ? product.nameFr ?? product.nameEn : product.nameEn; const image = product.images.find((item) => item.imageType === "PRIMARY_WHOLESALE") ?? product.images.find((item) => item.imageType === "CARTON") ?? product.images.find((item) => item.imageType === "MULTIPACK") ?? product.images[0];
  const estimate = wholesaleMarketEstimates[product.slug];
  const pricedVariants = product.variants.map((variant) => {
    const options = variant.packagings.map((packaging) => {
      const price = variant.prices.find((item) => item.packagingId === packaging.id) ?? null;
      const marketEstimate = !price && estimate && Number(packaging.unitsPerPackage) === Number(estimate.unitsPerPackage) ? estimate : null;
      return { packaging, price, estimate: marketEstimate };
    });
    return { variant, options };
  });
  const formatXaf = (amount: string) => new Intl.NumberFormat(fr ? "fr-CM" : "en-CM", { style: "currency", currency: "XAF", maximumFractionDigits: 0 }).format(Number(amount));
  const hasEstimateOption = pricedVariants.some(({ options }) => options.some((option) => option.estimate));
  return <div className="container portal-page">
    <nav className="portal-breadcrumb"><Link href={"/" + locale + "/portal/products"}>{fr ? "Catalogue" : "Catalogue"}</Link><span>/</span><span>{name}</span></nav>
    <div className="portal-product-detail">
      <div className="portal-detail-gallery">
        <div className="portal-detail-main-image">
          {image ? <Image src={productImageSrc(image.storageKey)} unoptimized alt={(fr ? image.altTextFr : image.altTextEn) || name} fill priority sizes="(max-width:800px) 100vw, 46vw" /> : <span>{name.slice(0, 1)}</span>}
        </div>
        {product.images.length > 1 && <div className="portal-detail-thumbs">{product.images.slice(1, 5).map((item) => <div key={item.id}><Image src={productImageSrc(item.storageKey)} unoptimized alt={(fr ? item.altTextFr : item.altTextEn) || name} fill sizes="100px" /></div>)}</div>}
      </div>
      <div className="portal-detail-copy">
        <p className="eyebrow">{product.brand?.name ?? (fr ? product.category.nameFr : product.category.nameEn)}</p>
        <h1>{name}</h1>
        <p className="portal-detail-category">{fr ? product.category.nameFr : product.category.nameEn}{product.countryOfOrigin ? " · " + product.countryOfOrigin : ""}</p>
        {product.descriptionEn || product.descriptionFr ? <p className="portal-detail-description">{fr ? product.descriptionFr ?? product.descriptionEn : product.descriptionEn ?? product.descriptionFr}</p> : null}
        {pricedVariants.map(({ variant, options }) => <section className="portal-variant-panel" key={variant.id}>
          <strong className="portal-variant-title">{fr ? variant.nameFr ?? variant.nameEn ?? "Format" : variant.nameEn ?? "Format"}</strong>
          {options.length ? <div className="portal-variant-buy-options">{options.map(({ packaging, price, estimate: marketEstimate }) => (
            <div className="portal-variant-buy-option" key={packaging.id}>
              {product.images.find((item) => item.packagingId === packaging.id) && <Image className="portal-package-image" src={productImageSrc(product.images.find((item) => item.packagingId === packaging.id)!.storageKey)} unoptimized alt={fr ? `${name} · ${packaging.nameFr}` : `${name} · ${packaging.nameEn}`} width={72} height={72} />}
              <div>
                <span>{fr ? packaging.nameFr : packaging.nameEn} · {packaging.unitsPerPackage.toString()} {fr ? packaging.unit.nameFr : packaging.unit.nameEn}</span>
                <strong>{price ? formatXaf(price.amount.toString()) : marketEstimate ? <>{formatXaf(marketEstimate.amount)}<small>{fr ? "Estimation · approbation requise" : "Estimate · pending approval"} · <a href={marketEstimate.sourceUrl} target="_blank" rel="noreferrer">{fr ? "Source" : "Source"}</a></small></> : (fr ? "Prix sur demande" : "Price on request")}</strong>
              </div>
              <AddToBasketButton variantId={variant.id} packagingId={packaging.id} locale={locale} quantity={variant.minimumSellingQuantity.toString()} />
            </div>
          ))}</div> : <p className="portal-price-on-request">{fr ? "Conditionnement de gros à confirmer. Demandez un devis." : "Wholesale packaging to be confirmed. Request a quotation."}</p>}
        </section>)}
        {estimate && !hasEstimateOption && <section className="portal-variant-panel">
          <div className="portal-variant-buy-option"><div><span>{fr ? estimate.packageFr : estimate.packageEn}</span><strong>{formatXaf(estimate.amount)}<small>{fr ? "Estimation · approbation requise" : "Estimate · pending approval"} · <a href={estimate.sourceUrl} target="_blank" rel="noreferrer">Source</a></small></strong></div></div>
          <p className="portal-price-on-request">{fr ? "Conditionnement à confirmer avant commande." : "Confirm the package configuration before ordering."}</p>
        </section>}
        <p className="portal-price-note">{fr ? "Les tarifs standard sont par conditionnement. Les estimations sont indicatives jusqu’à validation par la direction. Les conditions finales sont confirmées dans le devis." : "Standard prices are per package. Estimates are indicative until approved by management. Final terms are confirmed in the quotation."}</p>
        <Link className="portal-basket-cta" href={"/" + locale + "/portal/quotation-basket"}>{fr ? "Voir le panier de devis →" : "View quotation basket →"}</Link>
      </div>
    </div>
  </div>;
}
