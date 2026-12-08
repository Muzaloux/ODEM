import { prisma } from "@/lib/prisma";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { addVariantToProduct } from "@/features/catalogue/catalogue.service";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let userId: string;
  try { userId = await requireApiPermission("products.update"); } catch (error) { return apiError(error); }
  let body: unknown;
  try { body = await request.json(); } catch { return jsonBodyError(); }
  const { id } = await params;
  try {
    const variant = await addVariantToProduct(id, body, userId);
    await prisma.auditLog.create({ data: { userId, action: "product.variant_created", entity: "Product", entityId: id, metadata: { variantId: variant.id } } });
    return Response.json(variant, { status: 201 });
  } catch (error) { return apiError(error); }
}
