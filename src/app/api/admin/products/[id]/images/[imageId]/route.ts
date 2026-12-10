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
    const originalFilename = image.originalStorageKey ? /^\/catalogue\/([a-z0-9-]+\.(?:jpe?g|png|webp))$/i.exec(image.originalStorageKey)?.[1] : null;
    const derivativeFilename = filename && !filename.toLowerCase().endsWith(".webp") ? filename.replace(/\.(?:jpe?g|png)$/i, ".webp") : null;
    const filesToRemove = [...new Set([filename, originalFilename, derivativeFilename].filter((value): value is string => Boolean(value)))];
    if (filesToRemove.length) await createAdminClient().storage.from("catalogue").remove(filesToRemove);
    return Response.json({ deleted: true });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; imageId: string }> }) {
  try {
    const session = await auth();
    if (!session?.user) throw new InventoryError("UNAUTHORIZED", "Sign in to continue.", 401);
    if (session.user.mustChangePassword) throw new InventoryError("PASSWORD_CHANGE_REQUIRED", "Change your temporary password before continuing.", 403);
    if (!(await hasPermission(session.user.id, "products.update"))) throw new InventoryError("FORBIDDEN", "You do not have permission to edit product images.", 403);

    const { id, imageId } = await params;
    const image = await prisma.productImage.findFirst({ where: { id: imageId, productId: id }, select: { id: true, variantId: true } });
    if (!image) throw new InventoryError("PRODUCT_IMAGE_NOT_FOUND", "Product image not found.", 404);
    const body = await request.json();
    const imageTypes = ["PRIMARY_WHOLESALE", "CARTON", "MULTIPACK", "INDIVIDUAL_PRODUCT", "PACKAGING_DETAIL"];
    const reuseStatuses = ["UNVERIFIED", "PERMITTED", "PROHIBITED"];
    const data: Record<string, unknown> = {};
    if (typeof body.imageType === "string" && imageTypes.includes(body.imageType)) data.imageType = body.imageType;
    else if (body.imageType !== undefined) throw new InventoryError("INVALID_IMAGE_TYPE", "Choose a valid product image type.", 400);
    if (typeof body.reuseStatus === "string" && reuseStatuses.includes(body.reuseStatus)) {
      data.reuseStatus = body.reuseStatus;
      data.verifiedAt = body.reuseStatus === "UNVERIFIED" ? null : new Date();
    } else if (body.reuseStatus !== undefined) throw new InventoryError("INVALID_REUSE_STATUS", "Choose a valid image reuse status.", 400);
    if (body.sourceUrl !== undefined) {
      const value = typeof body.sourceUrl === "string" ? body.sourceUrl.trim() : "";
      if (value) {
        let url: URL;
        try { url = new URL(value); } catch { throw new InventoryError("INVALID_SOURCE_URL", "Enter a valid image source URL.", 400); }
        if (!['http:', 'https:'].includes(url.protocol)) throw new InventoryError("INVALID_SOURCE_URL", "Enter a valid image source URL.", 400);
      }
      data.sourceUrl = value || null;
    }
    if (body.packagingId !== undefined) {
      const packagingId = typeof body.packagingId === "string" ? body.packagingId || null : null;
      const packaging = packagingId ? await prisma.productPackaging.findFirst({ where: { id: packagingId, variant: { productId: id } }, select: { id: true, variantId: true } }) : null;
      if (packagingId && !packaging) throw new InventoryError("INVALID_PACKAGING", "Choose packaging that belongs to this product.", 400);
      data.packagingId = packaging?.id ?? null;
      data.variantId = packaging?.variantId ?? image.variantId;
    }
    if (body.sortOrder !== undefined) {
      if (!Number.isInteger(body.sortOrder) || body.sortOrder < 0 || body.sortOrder > 10000) throw new InventoryError("INVALID_IMAGE_ORDER", "Image order must be a whole number from 0 to 10000.", 400);
      data.sortOrder = body.sortOrder;
    }
    if (body.isPrimary === true || body.imageType === "PRIMARY_WHOLESALE") {
      await prisma.$transaction(async (tx) => {
        await tx.productImage.updateMany({ where: { productId: id }, data: { isPrimary: false } });
        await tx.productImage.update({ where: { id: imageId }, data: { ...data, isPrimary: true } });
      });
    } else {
      if (body.isPrimary === false) data.isPrimary = false;
      if (!Object.keys(data).length) throw new InventoryError("EMPTY_IMAGE_UPDATE", "Choose at least one image setting to update.", 400);
      await prisma.productImage.update({ where: { id: imageId }, data });
    }
    await prisma.auditLog.create({ data: { userId: session.user.id, action: "product.image_updated", entity: "Product", entityId: id, metadata: { imageId, ...data, ...(body.isPrimary === true ? { isPrimary: true } : {}) } } });
    return Response.json({ updated: true });
  } catch (error) {
    return apiError(error);
  }
}
