import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { addPrice } from "@/features/catalogue/catalogue.service";
import { InventoryError } from "@/features/inventory/errors";

const schema = z.object({ prices: z.array(z.object({ variantId: z.string().min(1), packagingId: z.string().optional(), amount: z.string().regex(/^\d+(?:\.\d{1,2})?$/), minimumQuantity: z.string().regex(/^\d+(?:\.\d{1,4})?$/).default("1") })).min(1).max(100) });

export async function POST(request: Request) {
  let userId: string;
  try { userId = await requireApiPermission("pricing.manage"); } catch (error) { return apiError(error); }
  let body: unknown;
  try { body = await request.json(); } catch { return jsonBodyError(); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid wholesale price update." }, { status: 400 });
  try {
    const saved = await prisma.$transaction(async (tx) => {
      const results = [];
      for (const item of parsed.data.prices) results.push(await addPrice(tx, { ...item, type: "WHOLESALE", reason: "Bulk wholesale price update" }, userId));
      return results;
    });
    await prisma.auditLog.create({ data: { userId, action: "product.prices_bulk_set", entity: "ProductVariant", entityId: String(parsed.data.prices.length), metadata: { count: saved.length, type: "WHOLESALE" } } });
    return Response.json({ updated: saved.length });
  } catch (error) { if (error instanceof Error && "code" in error) return apiError(error); return apiError(new InventoryError("INVALID_PRICE", "Unable to apply bulk prices.")); }
}
