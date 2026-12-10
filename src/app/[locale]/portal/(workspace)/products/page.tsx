import Image from "next/image";
import Link from "next/link";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { AddToBasketButton } from "@/components/add-to-basket-button";
import { FavouriteToggle } from "@/components/favourite-toggle";
import { redirect } from "next/navigation";
import { productImageSrc } from "@/lib/product-image";
import { wholesaleMarketEstimates } from "@/lib/wholesale-market-estimates";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function CustomerProductsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string; category?: string; brand?: string }> }) {
  const [{ locale }, session, search] = await Promise.all([params, auth(), searchParams]);
  if (!session?.user?.customerId) redirect(`/${locale}/portal/status`);
  const fr = locale === "fr"; const q = (search.q ?? "").trim().slice(0, 100); const categorySlug = (search.category ?? "").trim().slice(0, 100); const brandSlug = (search.brand ?? "").trim().slice(0, 100);
  const publicProduct = { status: "ACTIVE" as const, publication: "PUBLISHED" as const, category: { active: true } };
  const [categories, brands, products, total] = await Promise.all([
    prisma.productCategory.findMany({ where: { active: true, products: { some: publicProduct } }, orderBy: [{ displayOrder: "asc" }, { nameEn: "asc" }], select: { id: true, slug: true, nameEn: true, nameFr: true } }),
    prisma.brand.findMany({ where: { active: true, products: { some: { ...publicProduct } } }, orderBy: { name: "asc" }, select: { id: true, slug: true, name: true } }),
    prisma.product.findMany({
      where: { ...publicProduct, ...(categorySlug ? { category: { active: true, slug: categorySlug } } : {}), ...(brandSlug ? { brand: { slug: brandSlug, active: true } } : {}), ...(q ? { OR: [{ nameEn: { contains: q, mode: "insensitive" } }, { nameFr: { contains: q, mode: "insensitive" } }, { brand: { name: { contains: q, mode: "insensitive" } } }] } : {}) },
      orderBy: [{ nameEn: "asc" }], take: 48,
      select: {
        id: true, slug: true, nameEn: true, nameFr: true,
        brand: { select: { name: true } },
        category: { select: { nameEn: true, nameFr: true } },
        images: { where: { reuseStatus: "PERMITTED" }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], select: { storageKey: true, altTextEn: true, altTextFr: true, imageType: true, packagingId: true, isPrimary: true } },
        variants: { where: { active: true }, orderBy: { isDefault: "desc" }, take: 1, select: {
          id: true, nameEn: true, nameFr: true, minimumSellingQuantity: true,
          packagings: { where: { active: true }, orderBy: { unitsPerPackage: "asc" }, include: { unit: { select: { nameEn: true, nameFr: true } } } },
          prices: { where: { type: "WHOLESALE", currency: "XAF", effectiveFrom: { lte: new Date() }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }, orderBy: { effectiveFrom: "desc" }, select: { packagingId: true, amount: true, minimumQuantity: true, currency: true } },
        } },
      },
    }),
    prisma.product.count({ where: { ...publicProduct, ...(categorySlug ? { category: { active: true, slug: categorySlug } } : {}), ...(brandSlug ? { brand: { slug: brandSlug, active: true } } : {}), ...(q ? { OR: [{ nameEn: { contains: q, mode: "insensitive" } }, { nameFr: { contains: q, mode: "insensitive" } }, { brand: { name: { contains: q, mode: "insensitive" } } }] } : {}) } }),
  ]);
  const favoriteRows = session.user.portalAccountId ? await prisma.customerFavorite.findMany({ where: { accountId: session.user.portalAccountId, productId: { in: products.map((product) => product.id) } }, select: { productId: true } }) : [];
  const favoriteIds = new Set(favoriteRows.map((item) => item.productId));
  const cards = products.map((product) => {
    const variant = product.variants[0];
    const estimate = wholesaleMarketEstimates[product.slug];
    const packageOffers = variant?.packagings.map((packaging) => {
      const price = variant.prices.find((item) => item.packagingId === packaging.id);
      const marketEstimate = !price && estimate && Number(packaging.unitsPerPackage) === Number(estimate.unitsPerPackage) ? estimate : null;
      return { packaging, price, estimate: marketEstimate };
    }) ?? [];
    const offer = packageOffers.find((item) => item.price) ?? packageOffers.find((item) => item.estimate) ?? packageOffers[0] ?? null;
    return { product, variant, offer, estimateWithoutPackage: !offer ? estimate : null, favorite: favoriteIds.has(product.id) };
  });
  const formatXaf = (amount: string) => new Intl.NumberFormat(fr ? "fr-CM" : "en-CM", { style: "currency", currency: "XAF", maximumFractionDigits: 0 }).format(Number(amount));
  return <div className="container portal-catalogue"><div className="portal-page-heading"><div><p className="eyebrow">{fr ? "CATALOGUE PROFESSIONNEL" : "BUSINESS CATALOGUE"}</p><h1>{fr ? "Produits en gros" : "Wholesale products"}</h1><p className="muted">{fr ? "Prix standards de gros par conditionnement. Les références de marché sont des estimations à valider par la direction." : "Standard wholesale prices per package. Market references are estimates pending management approval."}</p></div><Link className="portal-basket-cta" href={`/${locale}/portal/quotation-basket`}>▱ <span>{fr ? "Panier de devis" : "Quotation basket"}</span></Link></div>
    <form className="portal-filter-bar" action={`/${locale}/portal/products`}><label className="visually-hidden" htmlFor="portal-product-q">{fr ? "Rechercher" : "Search"}</label><input id="portal-product-q" type="search" name="q" placeholder={fr ? "Produit ou marque" : "Product or brand"} defaultValue={q}/><label className="visually-hidden" htmlFor="portal-product-category">{fr ? "Catégorie" : "Category"}</label><select id="portal-product-category" name="category" defaultValue={categorySlug}><option value="">{fr ? "Toutes les catégories" : "All categories"}</option>{categories.map((category) => <option key={category.id} value={category.slug}>{fr ? category.nameFr : category.nameEn}</option>)}</select><label className="visually-hidden" htmlFor="portal-product-brand">{fr ? "Marque" : "Brand"}</label><select id="portal-product-brand" name="brand" defaultValue={brandSlug}><option value="">{fr ? "Toutes les marques" : "All brands"}</option>{brands.map((brand) => <option key={brand.id} value={brand.slug}>{brand.name}</option>)}</select><button className="portal-filter-submit" type="submit">{fr ? "Filtrer" : "Filter"}</button></form>
    <p className="portal-results-count">{total.toLocaleString(fr ? "fr-CM" : "en-CM")} {fr ? "produits" : "products"}</p>
    {cards.length ? <div className="portal-product-grid">{cards.map(({ product, variant, offer, estimateWithoutPackage, favorite }) => {
      const name = fr ? product.nameFr ?? product.nameEn : product.nameEn;
      const packaging = offer?.packaging;
      const image = (packaging && product.images.find((candidate) => candidate.packagingId === packaging.id))
        ?? product.images.find((candidate) => candidate.imageType === "PRIMARY_WHOLESALE")
        ?? product.images.find((candidate) => candidate.imageType === "CARTON")
        ?? product.images.find((candidate) => candidate.imageType === "MULTIPACK")
        ?? product.images.find((candidate) => candidate.isPrimary)
        ?? product.images[0];
      const price = offer?.price;
      const estimate = offer?.estimate ?? estimateWithoutPackage;
      const packagingLabel = packaging
        ? [fr ? packaging.nameFr : packaging.nameEn, packaging.unitsPerPackage.toString(), fr ? packaging.unit.nameFr : packaging.unit.nameEn].filter(Boolean).join(" · ")
        : estimate ? (fr ? estimate.packageFr : estimate.packageEn) : (fr ? "Conditionnement confirmé sur devis" : "Packaging confirmed in quotation");
      return <article className="portal-product-card" key={product.id}>
        <div className="portal-product-image-wrap">
          <Link className="portal-product-art" href={"/" + locale + "/portal/products/" + product.slug}>
            {image ? <Image src={productImageSrc(image.storageKey)} unoptimized alt={(fr ? image.altTextFr : image.altTextEn) || name} fill sizes="(max-width:600px) 46vw, (max-width:1050px) 30vw, 22vw" /> : <span>{name.slice(0, 1)}</span>}
          </Link>
          <FavouriteToggle productId={product.id} initialSaved={favorite} locale={locale}/>
        </div>
        <div className="portal-product-copy">
          <small className="portal-product-brand">{product.brand?.name ?? (fr ? product.category.nameFr : product.category.nameEn)}</small>
          <h2><Link href={"/" + locale + "/portal/products/" + product.slug}>{name}</Link></h2>
          <p className="portal-product-packaging">{packagingLabel}</p>
          <strong className="portal-product-price">
            {price
              ? formatXaf(price.amount.toString()) + " / " + (fr ? packaging?.nameFr : packaging?.nameEn)
              : estimate
                ? <>{formatXaf(estimate.amount)} / {fr ? estimate.packageFr : estimate.packageEn}<small>{fr ? "Estimation · approbation requise" : "Estimate · pending approval"} · <a href={estimate.sourceUrl} target="_blank" rel="noreferrer">Source</a></small></>
                : (fr ? "Prix sur demande" : "Price on request")}
          </strong>
          {price && Number(price.minimumQuantity) > 1 && <small className="portal-product-moq">{fr ? "Commande minimale" : "Minimum order"}: {price.minimumQuantity.toString()} {fr ? packaging?.nameFr : packaging?.nameEn}</small>}
          <div className="portal-product-actions">
            {variant && packaging
              ? <AddToBasketButton variantId={variant.id} packagingId={packaging.id} locale={locale} quantity={variant.minimumSellingQuantity.toString()} />
              : <Link className="portal-details-link" href={"/" + locale + "/portal/products/" + product.slug}>{fr ? "Demander un devis" : "Request a quote"}</Link>}
          </div>
        </div>
      </article>;
    })}</div> : <div className="portal-empty-inline"><p>{fr ? "Aucun produit ne correspond à vos filtres." : "No products match your filters."}</p><Link href={"/" + locale + "/portal/products"}>{fr ? "Effacer les filtres" : "Clear filters"}</Link></div>}
  </div>;
}
