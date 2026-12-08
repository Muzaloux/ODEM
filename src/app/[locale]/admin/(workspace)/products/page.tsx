import Image from "next/image";
import Link from "next/link";
import { Package, Plus } from "lucide-react";
import { auth } from "@/auth";
import { EmployeeRecordMenu } from "@/components/employee-record-menu";
import { ProductCreateForm } from "@/components/product-create-form";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getPermissions } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { productImageSrc } from "@/lib/product-image";

export default async function ProductsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ search?: string; category?: string; sort?: string; page?: string; view?: string }> }) {
  const [{ locale }, session, queryParams] = await Promise.all([params, auth(), searchParams]);
  const search = typeof queryParams.search === "string" ? queryParams.search.trim().slice(0, 80) : "";
  if (!session?.user) redirect(`/${locale}/login`);
  const permissions = await getPermissions(session.user.id);
  if (!permissions.has("products.view")) return <><h1>Products</h1><p>Access denied.</p></>;
  const category = typeof queryParams.category === "string" ? queryParams.category.slice(0, 64) : "";
  const sort = queryParams.sort === "name" ? "name" : "recent";
  const page = Math.max(1, Math.min(10000, Number.parseInt(queryParams.page ?? "1", 10) || 1));
  const grid = queryParams.view === "grid";
  const limit = 20;
  const [canCreate, canViewInventory, canEdit, canPrice] =
    ["products.create", "inventory.view", "products.update", "pricing.view"].map((permission) => permissions.has(permission));
  const where: Prisma.ProductWhereInput = {
    ...(category && { categoryId: category }),
    ...(search && { OR: [
      { nameEn: { contains: search, mode: "insensitive" } },
      { nameFr: { contains: search, mode: "insensitive" } },
      { variants: { some: { OR: [{ sku: { contains: search, mode: "insensitive" } }, { barcode: { contains: search, mode: "insensitive" } }] } } },
    ] }),
  };
  const [products, count, categories, units] = await Promise.all([
    prisma.product.findMany({
      where, orderBy: sort === "name" ? [{ [locale === "fr" ? "nameFr" : "nameEn"]: "asc" }, { id: "asc" }] : [{ updatedAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * limit, take: limit,
      include: {
        category: true, images: { where: { isPrimary: true }, take: 1, select: { storageKey: true, altTextEn: true, altTextFr: true } },
        variants: { include: {
          baseUnit: true,
          batches: { where: canViewInventory ? undefined : { id: { in: [] } }, select: { remainingQuantity: true, expiryDate: true, status: true } },
          balances: { where: canViewInventory ? undefined : { id: { in: [] } }, select: { onHandQuantity: true, reservedQuantity: true } },
          prices: { where: { type: "RETAIL", currency: "XAF", packagingId: null, effectiveFrom: { lte: new Date() }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }], ...(canPrice ? {} : { id: { in: [] } }) }, orderBy: { effectiveFrom: "desc" }, take: 1, select: { amount: true } },
        } },
      },
    }),
    prisma.product.count({ where }),
    prisma.productCategory.findMany({ where: { active: true }, orderBy: { displayOrder: "asc" } }),
    canCreate ? prisma.measurementUnit.findMany({ where: { active: true }, orderBy: { nameEn: "asc" } }) : [],
  ]);
  const fr = locale === "fr";
  const now = new Date();

  const href = (nextPage: number) => `?${new URLSearchParams({ search, category, sort, page: String(nextPage), ...(grid ? { view: "grid" } : {}) })}`;
  const rows = products.flatMap((product) => (product.variants.length ? product.variants : [null]).map((variant) => {
    const name = [fr ? product.nameFr || product.nameEn : product.nameEn, fr ? variant?.nameFr : variant?.nameEn].filter(Boolean).join(" · ");
    const available = variant?.batches.length
      ? variant.batches.filter((batch) => batch.status === "ACTIVE" && (!batch.expiryDate || batch.expiryDate > now)).reduce((sum, batch) => sum.add(batch.remainingQuantity), new Prisma.Decimal(0))
      : variant?.balances.reduce((sum, balance) => sum.add(balance.onHandQuantity.sub(balance.reservedQuantity)), new Prisma.Decimal(0));
    const image = product.images[0];
    return {
      key: variant?.id ?? product.id, variant: variant?.id, name, sku: variant?.sku ?? "—", category: fr ? product.category.nameFr : product.category.nameEn,
      unit: (fr ? variant?.baseUnit.nameFr : variant?.baseUnit.nameEn) ?? "—",
      price: variant?.prices[0] ? new Intl.NumberFormat(locale, { style: "currency", currency: "XAF" }).format(Number(variant.prices[0].amount)) : "—",
      stock: available?.toString() ?? "—", status: product.status, publication: product.publication,
      link: `/${locale}/admin/products/${product.id}`,
      thumb: image ? <Image src={productImageSrc(image.storageKey)} unoptimized alt="" width={48} height={48} className="admin-product-thumbnail" /> : <Package size={26} aria-hidden="true" />,
    };
  }));

  return <>
    <div className="employee-actions">
      <h1>{fr ? "Produits" : "Products"}</h1>
      {canCreate && <Link className="button" href="#add-product"><Plus size={17} />{fr ? "Ajouter un produit" : "Add product"}</Link>}
    </div>
    <form className="employee-filter" method="get">
      <label>{fr ? "Rechercher" : "Search"}<input name="search" type="search" defaultValue={search} placeholder={fr ? "Nom, SKU ou code-barres" : "Name, SKU or barcode"} /></label>
      <label>{fr ? "Catégorie" : "Category"}<select name="category" defaultValue={category}><option value="">{fr ? "Toutes" : "All"}</option>{categories.map((item) => <option key={item.id} value={item.id}>{fr ? item.nameFr : item.nameEn}</option>)}</select></label>
      <label>{fr ? "Trier" : "Sort"}<select name="sort" defaultValue={sort}><option value="recent">{fr ? "Modifiés récemment" : "Recently updated"}</option><option value="name">{fr ? "Nom" : "Name"}</option></select></label>
      <label>{fr ? "Vue" : "View"}<select name="view" defaultValue={grid ? "grid" : "list"}><option value="list">{fr ? "Liste" : "List"}</option><option value="grid">{fr ? "Images" : "Images"}</option></select></label>
      <button className="button">{fr ? "Appliquer" : "Apply"}</button>
    </form>
    <p className="muted">{count} {fr ? "produits" : "products"}</p>
    {rows.length === 0 && <p>{fr ? "Aucun produit trouvé." : "No products found."}</p>}
    <div className={grid ? "employee-product-grid" : "employee-record-cards"}>
      {rows.map((row) => <article key={row.key} className="employee-record-card">
        <div className="admin-product-cell">{row.thumb}<div><Link href={row.link}><strong>{row.name}</strong></Link><p className="muted">{row.sku} · {row.category}</p></div></div>
        <dl>
          <div><dt>{fr ? "Publication" : "Publication"}</dt><dd>{row.publication}</dd></div>
          {canViewInventory && <div><dt>{fr ? "Disponible" : "Available"}</dt><dd>{row.stock}</dd></div>}
          {canPrice && <div><dt>{fr ? "Prix de détail" : "Retail price"}</dt><dd>{row.price}</dd></div>}
        </dl>
        <EmployeeRecordMenu locale={locale} record={row.name} actions={[
          { href: row.link, label: fr ? "Voir le produit" : "View product" },
          ...(canEdit ? [
            { href: row.link + "#product-editor", label: fr ? "Modifier" : "Edit" },
            { href: row.link + "#product-variants", label: fr ? "Variantes et unités" : "Variants and units" },
            { href: row.link + "#product-images", label: fr ? "Gérer les images" : "Manage images" },
          ] : []),
          ...(canEdit && permissions.has("pricing.manage") ? [{ href: row.link + "#product-pricing", label: fr ? "Modifier les prix" : "Update prices" }] : []),
          ...(row.variant && permissions.has("warehouses.view") ? [{ href: `/${locale}/admin/inventory?${new URLSearchParams({ q: row.sku === "—" ? row.name.split(" · ")[0] : row.sku })}`, label: fr ? "Consulter le stock" : "View stock" }] : []),
          ...(row.variant && permissions.has("invoices.create") && permissions.has("invoices.view") ? [{ href: `/${locale}/admin/sales?type=INVOICE&variant=${row.variant}#create-document`, label: fr ? "Ajouter à une facture" : "Add to invoice" }] : []),
          ...(row.variant && permissions.has("quotations.manage") ? [{ href: `/${locale}/admin/sales?type=QUOTATION&variant=${row.variant}#create-document`, label: fr ? "Ajouter à un devis" : "Add to quotation" }] : []),
        ]} />
      </article>)}
    </div>
    {!grid && rows.length > 0 && <div className="table-wrap employee-desktop-table"><table><thead><tr>
      <th>{fr ? "Produit" : "Product"}</th><th>{fr ? "Catégorie" : "Category"}</th><th>SKU</th><th>{fr ? "Unité" : "Unit"}</th>
      {canViewInventory && <th>{fr ? "Disponibilité" : "Availability"}</th>}{canPrice && <th>{fr ? "Prix de détail" : "Retail price"}</th>}
      <th>{fr ? "Statut" : "Status"}</th><th>{fr ? "Publication" : "Publication"}</th>
    </tr></thead><tbody>{rows.map((row) => <tr key={row.key}>
      <td><Link className="admin-product-cell" href={row.link}>{row.thumb}{row.name}</Link></td><td>{row.category}</td><td>{row.sku}</td><td>{row.unit}</td>
      {canViewInventory && <td>{row.stock}</td>}{canPrice && <td>{row.price}</td>}<td>{row.status}</td><td>{row.publication}</td>
    </tr>)}</tbody></table></div>}
    <nav className="employee-actions" aria-label={fr ? "Pagination des produits" : "Product pagination"}>
      {page > 1 && <Link className="button" href={href(page - 1)}>{fr ? "Précédent" : "Previous"}</Link>}
      {page * limit < count && <Link className="button" href={href(page + 1)}>{fr ? "Suivant" : "Next"}</Link>}
    </nav>
    {canCreate && <section id="add-product"><ProductCreateForm categories={categories} units={units} locale={locale} /></section>}
  </>;
}
