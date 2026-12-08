import { randomUUID } from "node:crypto";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-security";
import { createAdminClient } from "@/lib/supabase/admin";
import { InventoryError } from "@/features/inventory/errors";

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
    const files = form.getAll("files").filter((entry): entry is File => entry instanceof File);
    if (!files.length || files.length > 5) throw new InventoryError("INVALID_IMAGES", "Choose between one and five images.", 400);
    if (files.some((file) => !extensions[file.type] || file.size <= 0 || file.size > maxFileBytes) || files.reduce((total, file) => total + file.size, 0) > maxUploadBytes) {
      throw new InventoryError("INVALID_IMAGES", "Choose JPEG, PNG or WebP images with a combined upload size of 4 MB or less.", 400);
    }

    const storage = createAdminClient().storage.from("catalogue");
    const existingCount = await prisma.productImage.count({ where: { productId: id } });
    const saved = [];
    for (const [index, file] of files.entries()) {
      const filename = randomUUID() + "." + extensions[file.type];
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { error: uploadError } = await storage.upload(filename, bytes, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      try {
        saved.push(await prisma.productImage.create({
          data: {
            productId: id,
            storageKey: "/catalogue/" + filename,
            mimeType: file.type,
            fileSize: file.size,
            altTextEn: file.name.slice(0, 180) || null,
            sortOrder: existingCount + index,
            isPrimary: existingCount === 0 && index === 0,
          },
          select: { id: true, storageKey: true, mimeType: true, altTextEn: true, isPrimary: true, sortOrder: true },
        }));
      } catch (error) {
        await storage.remove([filename]);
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
