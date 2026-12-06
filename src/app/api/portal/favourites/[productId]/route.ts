import { prisma } from "@/lib/prisma";
import { customerApiError, requirePortalAccount } from "@/lib/customer-portal";

export async function POST(_request: Request, { params }: { params: Promise<{ productId: string }> }) {
  try {
    const { account } = await requirePortalAccount({ approved: true });
    const { productId } = await params;
    const product = await prisma.product.findFirst({ where: { id: productId, status: "ACTIVE", publication: "PUBLISHED", category: { active: true } }, select: { id: true } });
    if (!product) return Response.json({ error: "Product not found." }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
    await prisma.customerFavorite.upsert({ where: { accountId_productId: { accountId: account.id, productId } }, create: { accountId: account.id, productId }, update: {} });
    return Response.json({ saved: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return customerApiError(error); }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ productId: string }> }) {
  try {
    const { account } = await requirePortalAccount({ approved: true });
    const { productId } = await params;
    await prisma.customerFavorite.deleteMany({ where: { accountId: account.id, productId } });
    return Response.json({ saved: false }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return customerApiError(error); }
}
