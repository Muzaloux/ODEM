import { auth } from "@/auth";
import { PricingWorkspace } from "@/components/pricing-workspace";
import { prisma } from "@/lib/prisma";
import { getPermissions } from "@/lib/permissions";
import { productImageSrc } from "@/lib/product-image";
import { wholesaleMarketEstimates } from "@/lib/wholesale-market-estimates";
import { redirect } from "next/navigation";

export default async function PricingPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string; category?: string; brand?: string; packaging?: string; status?: string }> }) {
  const [{ locale }, session, filters] = await Promise.all([params, auth(), searchParams]);
  if (!session?.user) redirect(`/${locale}/admin/login`);
  const permissions = await getPermissions(session.user.id);
  if (!permissions.has("pricing.view")) return <><h1>{locale === "fr" ? "Tarifs de gros" : "Wholesale pricing"}</h1><p>Access denied.</p></>;
  const fr = locale === "fr";
  const q = (filters.q ?? "").trim().slice(0, 80);
  const categoryId = filters.category ?? "";
  const brandId = filters.brand ?? "";
  const packagingId = filters.packaging ?? "";
  const products = await prisma.product.findMany({
    where: { ...(categoryId ? { categoryId } : {}), ...(brandId ? { brandId } : {}), ...(q ? { OR: [{ nameEn: { contains: q, mode: "insensitive" } }, { nameFr: { contains: q, mode: "insensitive" } }, { variants: { some: { sku: { contains: q, mode: "insensitive" } } } }] } : {}) },
    orderBy: [{ updatedAt: "desc" }], take: 100,
    include: { category: { select: { nameEn: true, nameFr: true } }, brand: { select: { name: true } }, images: { where: { isPrimary: true }, take: 1, select: { storageKey: true, altTextEn: true, altTextFr: true } }, variants: { where: { active: true }, include: { baseUnit: { select: { nameEn: true, nameFr: true } }, packagings: { where: { active: true }, include: { unit: { select: { nameEn: true, nameFr: true } } } }, prices: { where: { type: { in: permissions.has("pricing.cost.view") ? ["WHOLESALE", "PURCHASE_COST"] : ["WHOLESALE"] }, effectiveFrom: { lte: new Date() }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }, orderBy: { effectiveFrom: "desc" } }, priceHistory: { where: { type: "WHOLESALE" }, orderBy: { createdAt: "desc" }, take: 50, select: { packagingId: true, previousAmount: true, newAmount: true, currency: true, createdAt: true, reason: true } } } } },
  });
  const [categories, brands] = await Promise.all([prisma.productCategory.findMany({ where: { active: true }, select: { id: true, nameEn: true, nameFr: true }, orderBy: { displayOrder: "asc" } }), prisma.brand.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } })]);
  const packageOptions = products.flatMap((product) => product.variants.flatMap((variant) => variant.packagings.map((packaging) => ({ id: packaging.id, label: fr ? packaging.nameFr : packaging.nameEn }))));
  const rows = products.flatMap((product) => product.variants.flatMap((variant) => variant.packagings.map((packaging) => {
    const prices = variant.prices.filter((price) => price.packagingId === packaging.id);
    const wholesale = prices.find((price) => price.type === "WHOLESALE");
    const cost = prices.find((price) => price.type === "PURCHASE_COST");
    const units = packaging.unitsPerPackage.toString();
    const packageHistory = variant.priceHistory.filter((entry) => entry.packagingId === packaging.id);
    const history = packageHistory[0];
    const historyEntries = packageHistory.slice(0, 5).map((entry) => ({ previous: entry.previousAmount?.toString() ?? null, amount: entry.newAmount.toString(), currency: entry.currency, date: entry.createdAt.toISOString(), reason: entry.reason ?? "" }));
    const estimate = wholesaleMarketEstimates[product.slug];
    const marketEstimate = estimate && Number(estimate.unitsPerPackage) === Number(units) ? { amount: Number(estimate.amount), url: estimate.sourceUrl, label: estimate.sourceLabel } : null;
    return { id: `${variant.id}:${packaging.id}`, variantId: variant.id, packagingId: packaging.id, name: [fr ? product.nameFr || product.nameEn : product.nameEn, fr ? variant.nameFr : variant.nameEn].filter(Boolean).join(" · "), sku: variant.sku ?? "—", category: fr ? product.category.nameFr : product.category.nameEn, brand: product.brand?.name ?? "—", unit: fr ? packaging.nameFr : packaging.nameEn, factor: units, minimumQuantity: wholesale?.minimumQuantity.toString() ?? "1", price: wholesale?.amount.toString() ?? "", estimate: marketEstimate, cost: cost?.amount.toString() ?? "", currency: wholesale?.currency ?? cost?.currency ?? "XAF", image: product.images[0] ? productImageSrc(product.images[0].storageKey) : null, imageAlt: (fr ? product.images[0]?.altTextFr : product.images[0]?.altTextEn) ?? product.nameEn, updatedAt: wholesale?.effectiveFrom.toISOString() ?? history?.createdAt.toISOString() ?? "", priceReason: history?.reason ?? "", history: historyEntries };
  })));
  const status = filters.status === "missing" ? "missing" : filters.status === "recent" ? "recent" : "all";
  const visible = rows.filter((row) => !packagingId || row.packagingId === packagingId).filter((row) => status !== "missing" || !row.price).filter((row) => status !== "recent" || (row.updatedAt && Date.now() - new Date(row.updatedAt).getTime() < 30 * 86400000));
  return <><p className="muted">{fr ? "Produits et inventaire" : "Products and inventory"}</p><h1>{fr ? "Tarifs de gros" : "Wholesale pricing"}</h1><p className="muted">{fr ? "Définissez le tarif XAF approuvé pour chaque conditionnement. Les estimations de marché restent indicatives jusqu’à validation." : "Set the approved XAF price for each package. Market estimates remain indicative until approved."}</p>
    <form method="get" className="employee-filter pricing-filters"><label>{fr ? "Rechercher" : "Search"}<input name="q" type="search" defaultValue={q} placeholder={fr ? "Produit ou SKU" : "Product or SKU"}/></label><label>{fr ? "Catégorie" : "Category"}<select name="category" defaultValue={categoryId}><option value="">{fr ? "Toutes" : "All categories"}</option>{categories.map((item) => <option key={item.id} value={item.id}>{fr ? item.nameFr : item.nameEn}</option>)}</select></label><label>{fr ? "Marque" : "Brand"}<select name="brand" defaultValue={brandId}><option value="">{fr ? "Toutes" : "All brands"}</option>{brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>{fr ? "Emballage" : "Packaging"}<select name="packaging" defaultValue={packagingId}><option value="">{fr ? "Tous" : "All packaging"}</option>{packageOptions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><label>{fr ? "Filtre" : "View"}<select name="status" defaultValue={status}><option value="all">{fr ? "Tous les tarifs" : "All prices"}</option><option value="missing">{fr ? "Prix manquants" : "Missing prices"}</option><option value="recent">{fr ? "Modifiés récemment" : "Recently updated"}</option></select></label><button className="button">{fr ? "Filtrer" : "Filter"}</button></form>
    <PricingWorkspace locale={locale} rows={visible} canEdit={permissions.has("pricing.manage")} canViewCosts={permissions.has("pricing.cost.view")} canEditCosts={permissions.has("pricing.cost.manage")} />
  </>;
}
