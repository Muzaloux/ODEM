import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-security";
import { createAdminClient } from "@/lib/supabase/admin";
import { InventoryError } from "@/features/inventory/errors";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string; imageId: string }> }) {
  try {
    const session = await auth();
    if (!session?.user) throw new InventoryError("UNAUTHORIZED", "Sign in to continue.", 401);
    if (session.user.mustChangePassword) throw new InventoryError("PASSWORD_CHANGE_REQUIRED", "Change your temporary password before continuing.", 403);
    if (!(await hasPermission(session.user.id, "products.update"))) throw new InventoryError("FORBIDDEN", "You do not have permission to edit product images.", 403);

    const { id, imageId } = await params;
    const image = await prisma.productImage.findFirst({ where: { id: imageId, productId: id } });
    if (!image) throw new InventoryError("PRODUCT_IMAGE_NOT_FOUND", "Product image not found.", 404);
    await prisma.$transaction(async (tx) => {
      await tx.productImage.delete({ where: { id: imageId } });
      if (image.isPrimary) {
        const replacement = await tx.productImage.findFirst({ where: { productId: id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
        if (replacement) await tx.productImage.update({ where: { id: replacement.id }, data: { isPrimary: true } });
      }
      await tx.auditLog.create({ data: { userId: session.user.id, action: "product.image_removed", entity: "Product", entityId: id, metadata: { imageId } } });
    });

    const filename = /^\/catalogue\/([a-z0-9-]+\.(?:jpe?g|png|webp))$/i.exec(image.storageKey)?.[1];
    if (filename) await createAdminClient().storage.from("catalogue").remove([filename]);
    return Response.json({ deleted: true });
  } catch (error) {
    return apiError(error);
  }
}
