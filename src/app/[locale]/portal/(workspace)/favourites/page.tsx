import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { FavouriteToggle } from "@/components/favourite-toggle";
import { AddToBasketButton } from "@/components/add-to-basket-button";
import { productImageSrc } from "@/lib/product-image";
import { prisma } from "@/lib/prisma";

export default async function FavouritesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user?.portalAccountId) redirect(`/${locale}/portal/status`);
  const fr = locale === "fr";
  const saved = await prisma.customerFavorite.findMany({
    where: {
      accountId: session.user.portalAccountId,
      product: {
        status: "ACTIVE",
        publication: "PUBLISHED",
        category: { active: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      product: {
        select: {
          id: true,
          slug: true,
          nameEn: true,
          nameFr: true,
          brand: { select: { name: true } },
          category: { select: { nameEn: true, nameFr: true } },
          images: {
            where: { isPrimary: true },
            take: 1,
            select: { storageKey: true, altTextEn: true, altTextFr: true },
          },
          variants: {
            where: { active: true },
            orderBy: { isDefault: "desc" },
            take: 1,
            select: {
              id: true,
              minimumSellingQuantity: true,
              baseUnit: { select: { nameEn: true, nameFr: true } },
            },
          },
        },
      },
    },
  });
  return (
    <div className="container portal-page">
      <div className="portal-page-heading">
        <div>
          <p className="eyebrow">
            ODEM · {fr ? "SÉLECTION ENREGISTRÉE" : "SAVED SELECTION"}
          </p>
          <h1>{fr ? "Vos favoris" : "Your favourites"}</h1>
          <p>
            {fr
              ? "Retrouvez rapidement les produits qui vous intéressent."
              : "Keep the products you are considering close at hand."}
          </p>
        </div>
      </div>
      {saved.length ? (
        <div className="portal-product-grid">
          {saved.map(({ product }) => {
            const name = fr
              ? (product.nameFr ?? product.nameEn)
              : product.nameEn;
            const image = product.images[0];
            const variant = product.variants[0];
            return (
              <article className="portal-product-card" key={product.id}>
                <div className="portal-product-image-wrap">
                  <Link
                    className="portal-product-art"
                    href={`/${locale}/portal/products/${product.slug}`}
                  >
                    {image ? (
                      <Image
                        src={productImageSrc(image.storageKey)}
                        unoptimized
                        alt={(fr ? image.altTextFr : image.altTextEn) || name}
                        fill
                        sizes="(max-width:600px) 46vw, 23vw"
                      />
                    ) : (
                      <span>{name.slice(0, 1)}</span>
                    )}
                  </Link>
                  <FavouriteToggle
                    productId={product.id}
                    initialSaved
                    locale={locale}
                  />
                </div>
                <div className="portal-product-copy">
                  <small>
                    {product.brand?.name ??
                      (fr ? product.category.nameFr : product.category.nameEn)}
                  </small>
                  <h2>
                    <Link href={`/${locale}/portal/products/${product.slug}`}>
                      {name}
                    </Link>
                  </h2>
                  <p>
                    {fr
                      ? "Prix confirmé dans votre devis"
                      : "Pricing confirmed in your quotation"}
                  </p>
                  {variant ? (
                    <AddToBasketButton
                      variantId={variant.id}
                      locale={locale}
                      quantity={variant.minimumSellingQuantity.toString()}
                    />
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="portal-empty-inline">
          <h2>{fr ? "Aucun favori enregistré" : "No saved favourites yet"}</h2>
          <p>
            {fr
              ? "Enregistrez un produit depuis le catalogue pour le retrouver ici."
              : "Save a product from the catalogue to find it here."}
          </p>
          <Link href={`/${locale}/portal/products`}>
            {fr ? "Parcourir le catalogue →" : "Browse the catalogue →"}
          </Link>
        </div>
      )}
    </div>
  );
}
