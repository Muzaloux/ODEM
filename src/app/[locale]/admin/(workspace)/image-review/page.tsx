import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { productImageSrc } from "@/lib/product-image";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function ProductImageReviewPage({ params }: { params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user) redirect(`/${locale}/admin/login`);
  if (!(await hasPermission(session.user.id, "products.update"))) notFound();
  const fr = locale === "fr";
  const products = await prisma.product.findMany({
    orderBy: [{ status: "asc" }, { nameEn: "asc" }],
    select: {
      id: true, slug: true, nameEn: true, nameFr: true, status: true, publication: true,
      category: { select: { nameEn: true, nameFr: true } },
      images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], select: { id: true, storageKey: true, imageType: true, reuseStatus: true, isPrimary: true, altTextEn: true, altTextFr: true } },
      variants: { where: { active: true }, select: { packagings: { where: { active: true }, select: { id: true, nameEn: true, nameFr: true, unitsPerPackage: true } } } },
    },
  });
  const rows = products.map((product) => {
    const bulkImage = product.images.some((image) => ["PRIMARY_WHOLESALE", "CARTON", "MULTIPACK"].includes(image.imageType) && image.reuseStatus === "PERMITTED");
    const unverified = product.images.some((image) => image.reuseStatus === "UNVERIFIED");
    const packagingCount = product.variants.flatMap((variant) => variant.packagings).length;
    return { ...product, bulkImage, unverified, packagingCount };
  }).filter((product) => !product.bulkImage || product.unverified);
  const imagesCount = products.reduce((total, product) => total + product.images.length, 0);
  const bulkCount = products.filter((product) => product.images.some((image) => ["PRIMARY_WHOLESALE", "CARTON", "MULTIPACK"].includes(image.imageType) && image.reuseStatus === "PERMITTED")).length;
  return <>
    <div className="employee-actions"><div><p className="eyebrow">{fr ? "CATALOGUE PRODUITS" : "PRODUCT CATALOGUE"}</p><h1>{fr ? "Contrôle des images" : "Product image review"}</h1></div></div>
    <p className="muted">{fr ? "Les images de gros doivent correspondre au conditionnement actif et leurs droits de réutilisation doivent être vérifiés avant publication." : "Wholesale images must match an active package configuration, and commercial reuse must be verified before publication."}</p>
    <div className="admin-kpi-grid"><article className="admin-kpi-card"><small>{fr ? "Références produits" : "Product references"}</small><strong>{products.length}</strong></article><article className="admin-kpi-card"><small>{fr ? "Avec image en gros autorisée" : "With permitted bulk image"}</small><strong>{bulkCount}</strong></article><article className="admin-kpi-card"><small>{fr ? "Images existantes" : "Existing images"}</small><strong>{imagesCount}</strong></article><article className="admin-kpi-card"><small>{fr ? "À examiner" : "Needing review"}</small><strong>{rows.length}</strong></article></div>
    {rows.length ? <div className="employee-record-cards">{rows.map((product) => {
      const name = fr ? product.nameFr ?? product.nameEn : product.nameEn;
      const primary = product.images.find((image) => image.isPrimary) ?? product.images[0];
      return <article className="employee-record-card" key={product.id}>
        <div className="admin-product-cell">{primary ? <Image src={productImageSrc(primary.storageKey)} alt={(fr ? primary.altTextFr : primary.altTextEn) ?? name} width={72} height={72} unoptimized className="admin-product-thumbnail" /> : <span className="admin-product-thumbnail">—</span>}<div><strong>{name}</strong><p className="muted">{product.slug} · {fr ? product.category.nameFr : product.category.nameEn} · {product.status} / {product.publication}</p></div></div>
        <dl><div><dt>{fr ? "Image de gros" : "Wholesale image"}</dt><dd>{product.bulkImage ? (fr ? "Autorisée" : "Permitted") : (fr ? "Manquante ou non vérifiée" : "Missing or unverified")}</dd></div><div><dt>{fr ? "Images à vérifier" : "Unverified images"}</dt><dd>{product.images.filter((image) => image.reuseStatus === "UNVERIFIED").length}</dd></div><div><dt>{fr ? "Conditionnements actifs" : "Active packages"}</dt><dd>{product.packagingCount}</dd></div></dl>
        <Link className="button secondary" href={`/${locale}/admin/products/${product.id}#product-images`}>{fr ? "Examiner les images" : "Review product images"}</Link>
      </article>;
    })}</div> : <p className="panel">{fr ? "Toutes les images de gros et autorisations d’utilisation sont vérifiées." : "All wholesale images and reuse permissions are verified."}</p>}
  </>;
}
