import { calculateCommercialDraft, commercialWritePermission } from "@/features/sales/draft-calculation";
import { commercialDocumentSchema } from "@/features/sales/validation";
import { apiError, requireApiPermission } from "@/lib/api-security";

export async function POST(request: Request) {
  try {
    const parsed = commercialDocumentSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Choose a customer and valid document items." }, { status: 400 });
    await requireApiPermission(commercialWritePermission[parsed.data.type]);
    const preview = await calculateCommercialDraft(parsed.data);
    return Response.json({
      currency: preview.currency, subtotal: preview.subtotal.toFixed(2), tax: preview.taxTotal.toFixed(2), total: preview.total.toFixed(2),
      lines: preview.lines.map(({ unitPrice, taxAmount, lineSubtotal }) => ({ unitPrice, taxAmount, lineSubtotal })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error); }
}
