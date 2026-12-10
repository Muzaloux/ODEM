import { randomUUID } from "node:crypto";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-security";
import { createAdminClient } from "@/lib/supabase/admin";
import { InventoryError } from "@/features/inventory/errors";
import sharp from "sharp";

const maxFileBytes = 4 * 1024 * 1024;
const maxUploadBytes = 4 * 1024 * 1024;
const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session?.user) throw new InventoryError("UNAUTHORIZED", "Sign in to continue.", 401);
    if (session.user.mustChangePassword) throw new InventoryError("PASSWORD_CHANGE_REQUIRED", "Change your temporary password before continuing.", 403);
    const [canCreate, canUpdate] = await Promise.all([
      hasPermission(session.user.id, "products.create"),
      hasPermission(session.user.id, "products.update"),
    ]);
    if (!canCreate && !canUpdate) throw new InventoryError("FORBIDDEN", "You do not have permission to add product images.", 403);

    const { id } = await params;
    const product = await prisma.product.findUnique({ where: { id }, select: { id: true } });
    if (!product) throw new InventoryError("PRODUCT_NOT_FOUND", "Product not found.", 404);
    const form = await request.formData();
    const imageType = String(form.get("imageType") ?? "INDIVIDUAL_PRODUCT");
    const allowedTypes = ["PRIMARY_WHOLESALE", "CARTON", "MULTIPACK", "INDIVIDUAL_PRODUCT", "PACKAGING_DETAIL"];
    if (!allowedTypes.includes(imageType)) throw new InventoryError("INVALID_IMAGE_TYPE", "Choose a valid product image type.", 400);
    const packagingId = String(form.get("packagingId") ?? "") || null;
    const packaging = packagingId ? await prisma.productPackaging.findFirst({ where: { id: packagingId, variant: { productId: id } }, select: { id: true, variantId: true } }) : null;
    if (packagingId && !packaging) throw new InventoryError("INVALID_PACKAGING", "Choose packaging that belongs to this product.", 400);
    const files = form.getAll("files").filter((entry): entry is File => entry instanceof File);
    if (!files.length || files.length > 5) throw new InventoryError("INVALID_IMAGES", "Choose between one and five images.", 400);
    if (imageType === "PRIMARY_WHOLESALE" && files.length !== 1) throw new InventoryError("INVALID_IMAGES", "Upload one primary wholesale image at a time.", 400);
    if (files.some((file) => !extensions[file.type] || file.size <= 0 || file.size > maxFileBytes) || files.reduce((total, file) => total + file.size, 0) > maxUploadBytes) {
      throw new InventoryError("INVALID_IMAGES", "Choose JPEG, PNG or WebP images with a combined upload size of 4 MB or less.", 400);
    }

    const storage = createAdminClient().storage.from("catalogue");
    const sourceUrl = String(form.get("sourceUrl") ?? "").trim();
    if (sourceUrl) {
      let parsed: URL;
      try { parsed = new URL(sourceUrl); } catch { throw new InventoryError("INVALID_SOURCE_URL", "Enter a valid image source URL.", 400); }
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new InventoryError("INVALID_SOURCE_URL", "Enter a valid image source URL.", 400);
    }
    const existingCount = await prisma.productImage.count({ where: { productId: id } });
    const saved = [];
    for (const [index, file] of files.entries()) {
      const stem = randomUUID();
      const originalFilename = stem + "." + extensions[file.type];
      const optimizedFilename = stem + (file.type === "image/webp" ? "-optimized.webp" : ".webp");
      const originalBytes = new Uint8Array(await file.arrayBuffer());
      const optimizedBytes = new Uint8Array(await sharp(originalBytes).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 82, effort: 5 }).toBuffer());
      const { error: originalUploadError } = await storage.upload(originalFilename, originalBytes, { contentType: file.type, upsert: false });
      if (originalUploadError) throw originalUploadError;
      const { error: optimizedUploadError } = await storage.upload(optimizedFilename, optimizedBytes, { contentType: "image/webp", upsert: false });
      if (optimizedUploadError) { await storage.remove([originalFilename]); throw optimizedUploadError; }
      try {
        saved.push(await prisma.$transaction(async (tx) => {
          if (imageType === "PRIMARY_WHOLESALE" && index === 0) await tx.productImage.updateMany({ where: { productId: id }, data: { isPrimary: false } });
          return tx.productImage.create({
            data: {
            productId: id,
            variantId: packaging?.variantId ?? null,
            packagingId: packaging?.id ?? null,
            storageKey: "/catalogue/" + optimizedFilename,
            originalStorageKey: "/catalogue/" + originalFilename,
            mimeType: "image/webp",
            fileSize: optimizedBytes.byteLength,
            originalFileSize: file.size,
            imageType,
            sourceUrl: sourceUrl || null,
            altTextEn: file.name.slice(0, 180) || null,
            sortOrder: existingCount + index,
            isPrimary: (existingCount === 0 && index === 0) || (imageType === "PRIMARY_WHOLESALE" && index === 0),
          },
          select: { id: true, storageKey: true, mimeType: true, altTextEn: true, isPrimary: true, sortOrder: true },
          });
        }));
      } catch (error) {
        await storage.remove([optimizedFilename, originalFilename]);
        throw error;
      }
    }
    await prisma.auditLog.create({
      data: { userId: session.user.id, action: "product.images_uploaded", entity: "Product", entityId: id, metadata: { imageCount: saved.length } },
    });
    return Response.json({ images: saved }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
