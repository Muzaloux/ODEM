import { Prisma } from "@/generated/prisma/client";
import { taxConfigurationSchema } from "@/features/sales/validation";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try { await requireApiPermission("invoices.view"); return Response.json({ items: await prisma.taxConfiguration.findMany({ orderBy: [{ classification: "asc" }, { effectiveFrom: "desc" }] }) }); }
  catch (error) { return apiError(error); }
}
export async function POST(request: Request) {
  let actor: string; try { actor = await requireApiPermission("settings.manage"); } catch (error) { return apiError(error); }
  let raw: unknown; try { raw = await request.json(); } catch { return jsonBodyError(); }
  const parsed = taxConfigurationSchema.safeParse(raw); if (!parsed.success) return Response.json({ error: "Invalid tax configuration.", issues: parsed.error.flatten() }, { status: 400 });
  try {
    const data = parsed.data;
    if (data.expiresAt && data.expiresAt <= data.effectiveFrom) return Response.json({ error: "Expiry must be after the effective date." }, { status: 400 });
    const overlap = await prisma.taxConfiguration.findFirst({ where: { classification: data.classification, active: true, effectiveFrom: { lt: data.expiresAt ?? new Date("9999-12-31") }, OR: [{ expiresAt: null }, { expiresAt: { gt: data.effectiveFrom } }] } });
    if (overlap && overlap.effectiveFrom >= data.effectiveFrom) return Response.json({ error: "This classification already has an active rate at or after the requested effective date." }, { status: 409 });
    const item = await prisma.$transaction(async (tx) => {
      if (overlap) await tx.taxConfiguration.update({ where: { id: overlap.id }, data: { expiresAt: data.effectiveFrom } });
      const created = await tx.taxConfiguration.create({ data: { ...data, ratePercent: new Prisma.Decimal(data.ratePercent), expiresAt: data.expiresAt ?? null } });
      await tx.auditLog.create({ data: { userId: actor, action: "tax_configuration.created", entity: "TaxConfiguration", entityId: created.id, metadata: { classification: created.classification, ratePercent: created.ratePercent.toString(), supersedesId: overlap?.id ?? null } } });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return Response.json(item, { status: 201 });
  } catch (error) { return apiError(error); }
}
