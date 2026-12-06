import Image from "next/image";
import { auth } from "@/auth";
import { ProductCreateForm } from "@/components/product-create-form";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { productImageSrc } from "@/lib/product-image";

export default async function ProductsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ search?: string }> }) {
  const [{ locale }, session, queryParams] = await Promise.all([params, auth(), searchParams]);
  const search = queryParams.search?.trim().slice(0, 80) ?? "";
  if (!session?.user) redirect(`/${locale}/login`);
  try {
    await requirePermission(session.user.id, "products.view");
  } catch {
    return <><h1>Products</h1><p>Access denied.</p></>;
  }

  const [products, categories, units, canCreate, canViewInventory] = await Promise.all([
    prisma.product.findMany({
      where: search ? { OR: [
        { nameEn: { contains: search, mode: "insensitive" } },
        { nameFr: { contains: search, mode: "insensitive" } },
        { variants: { some: { OR: [{ sku: { contains: search, mode: "insensitive" } }, { barcode: { contains: search, mode: "insensitive" } }] } } },
      ] } : undefined,
      orderBy: { updatedAt: "desc" }, take: 100,
      include: {
        category: true, brand: true, images: { where: { isPrimary: true }, take: 1, select: { storageKey: true, altTextEn: true, altTextFr: true } },
        variants: { include: { baseUnit: true, batches: { select: { remainingQuantity: true, expiryDate: true, status: true } }, balances: { select: { onHandQuantity: true, reservedQuantity: true } } } },
      },
    }),
    prisma.productCategory.findMany({ where: { active: true }, orderBy: { displayOrder: "asc" } }),
    prisma.measurementUnit.findMany({ where: { active: true }, orderBy: { nameEn: "asc" } }),
    hasPermission(session.user.id, "products.create"),
    hasPermission(session.user.id, "inventory.view"),
  ]);
  const fr = locale === "fr";
  const now = new Date();

  return <>
    <p className="muted">{fr ? "Catalogue / Produits" : "Catalogue / Products"}</p>
    <h1>{fr ? "Produits" : "Products"}</h1>{search ? <p className="muted">{fr ? "Résultats pour" : "Results for"} “{search}”</p> : null}
    <p className="muted">{fr ? "Les brouillons restent privés jusqu’à leur publication autorisée." : "Drafts stay private until an authorized publication workflow is completed."}</p>
    {canCreate && <ProductCreateForm categories={categories} units={units} />}
    <section className="panel">
      <h2>{fr ? "Catalogue des produits" : "Product catalogue"}</h2>
      <div className="table-wrap"><table><thead><tr>
        <th>{fr ? "Produit" : "Product"}</th><th>{fr ? "Catégorie" : "Category"}</th><th>SKU</th><th>{fr ? "Unité" : "Unit"}</th>
        {canViewInventory && <th>{fr ? "Disponibilité" : "Availability"}</th>}<th>{fr ? "Statut" : "Status"}</th>
      </tr></thead><tbody>
        {products.flatMap((product) => product.variants.map((variant) => {
          const available = variant.batches.length
            ? variant.batches.filter((batch) => batch.status === "ACTIVE" && (!batch.expiryDate || batch.expiryDate > now)).reduce((sum, batch) => sum.add(batch.remainingQuantity), new Prisma.Decimal(0))
            : variant.balances.reduce((sum, balance) => sum.add(balance.onHandQuantity.sub(balance.reservedQuantity)), new Prisma.Decimal(0));
          return <tr key={variant.id}>
            <td><span className="admin-product-cell">{product.images[0]&&<Image src={productImageSrc(product.images[0].storageKey)} unoptimized alt={(fr?product.images[0].altTextFr:product.images[0].altTextEn)||""} width={42} height={42} className="admin-product-thumbnail"/>}<span>{fr ? product.nameFr || product.nameEn : product.nameEn}{(fr ? variant.nameFr : variant.nameEn) ? ` · ${fr ? variant.nameFr : variant.nameEn}` : ""}</span></span></td>
            <td>{fr ? product.category.nameFr : product.category.nameEn}</td><td>{variant.sku || "—"}</td><td>{fr ? variant.baseUnit.nameFr : variant.baseUnit.nameEn}</td>
            {canViewInventory && <td>{available.toString()}</td>}<td>{product.status}</td>
          </tr>;
        }))}
        {products.length === 0 && <tr><td colSpan={canViewInventory ? 6 : 5}>{fr ? "Aucun produit créé." : "No products have been created."}</td></tr>}
      </tbody></table></div>
    </section>
  </>;
}
