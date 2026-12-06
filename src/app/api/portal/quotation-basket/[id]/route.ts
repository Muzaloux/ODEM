import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { customerApiError, requirePortalAccount } from "@/lib/customer-portal";

const schema = z.object({ quantity: z.string().regex(/^\d+(?:\.\d{1,4})?$/).max(32) });

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { account } = await requirePortalAccount({ approved: true });
    const { id } = await params;
    let raw: unknown; try { raw = await request.json(); } catch { return Response.json({ error: "Invalid quantity." }, { status: 400 }); }
    const parsed = schema.safeParse(raw); if (!parsed.success) return Response.json({ error: "Enter a valid quantity." }, { status: 400 });
    const quantity = new Prisma.Decimal(parsed.data.quantity);
    if (!quantity.gt(0) || quantity.gt(1_000_000)) return Response.json({ error: "Quantity is outside the permitted range." }, { status: 400 });
    const item = await prisma.quotationBasketItem.findFirst({ where: { id, accountId: account.id, variant: { active: true, minimumSellingQuantity: { lte: quantity }, product: { status: "ACTIVE", publication: "PUBLISHED", publiclyVisible: true } } }, select: { id: true } });
    if (!item) return Response.json({ error: "Basket item not found." }, { status: 404 });
    const updated = await prisma.quotationBasketItem.update({ where: { id: item.id }, data: { quantity } });
    return Response.json({ id: updated.id, quantity: updated.quantity.toString() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return customerApiError(error); }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { account } = await requirePortalAccount({ approved: true });
    const { id } = await params;
    const deleted = await prisma.quotationBasketItem.deleteMany({ where: { id, accountId: account.id } });
    if (!deleted.count) return Response.json({ error: "Basket item not found." }, { status: 404 });
    return Response.json({ success: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return customerApiError(error); }
}
