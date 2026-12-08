import { auth } from "@/auth";
import { CategoryManagement } from "@/components/category-management";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";

export default async function CategoriesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const session = await auth();
  if (!session?.user) return null;
  try {
    await requirePermission(session.user.id, "categories.manage");
  } catch {
    return <><h1>{locale === "fr" ? "Catégories" : "Categories"}</h1><p>{locale === "fr" ? "Accès refusé." : "Access denied."}</p></>;
  }
  const categories = await prisma.productCategory.findMany({
    orderBy: [{ displayOrder: "asc" }, { nameEn: "asc" }],
    include: { _count: { select: { products: true } } },
  });
  return <>
    <p className="muted">{locale === "fr" ? "Catalogue / Gestion des catégories" : "Catalogue / Category management"}</p>
    <h1>{locale === "fr" ? "Catégories de produits" : "Product categories"}</h1>
    <p className="muted">{locale === "fr" ? "Créez, modifiez et gérez les catégories visibles dans le catalogue." : "Create, edit and manage categories used in the catalogue."}</p>
    <CategoryManagement locale={locale} initialCategories={categories} />
  </>;
}
