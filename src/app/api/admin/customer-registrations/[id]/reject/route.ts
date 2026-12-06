import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { InventoryError } from "@/features/inventory/errors";

const schema = z.object({ reason: z.string().trim().min(5).max(1000) });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actorId = await requireApiPermission("customers.portal.approvals.manage");
    const { id } = await params;
    let raw: unknown; try { raw = await request.json(); } catch { return jsonBodyError(); }
    const parsed = schema.safeParse(raw); if (!parsed.success) return Response.json({ error: "Provide a short reason for the decision." }, { status: 400 });
    const account = await prisma.$transaction(async (tx) => {
      const current = await tx.customerPortalAccount.findUnique({ where: { id }, include: { user: { select: { id: true } } } });
      if (!current) throw new InventoryError("REGISTRATION_NOT_FOUND", "Customer registration not found.", 404);
      if (current.status !== "PENDING_APPROVAL") throw new InventoryError("REGISTRATION_STATE", "This registration has already been reviewed.", 409);
      const updated = await tx.customerPortalAccount.update({ where: { id }, data: { status: "REJECTED", rejectionReason: parsed.data.reason } });
      await tx.auditLog.create({ data: { userId: actorId, action: "customer.portal.rejected", entity: "CustomerPortalAccount", entityId: id, metadata: { reason: parsed.data.reason } } });
      await tx.notification.create({ data: { userId: current.user.id, category: "account_review", titleEn: "Update about your ODEM account application", titleFr: "Mise à jour de votre demande de compte ODEM", bodyEn: parsed.data.reason, bodyFr: parsed.data.reason, href: "/en/portal/status", entityType: "CustomerPortalAccount", entityId: id, dedupeKey: `account-rejected:${id}` } });
      return updated;
    }, { isolationLevel: "Serializable" });
    return Response.json({ id: account.id, status: account.status });
  } catch (error) { return apiError(error); }
}
