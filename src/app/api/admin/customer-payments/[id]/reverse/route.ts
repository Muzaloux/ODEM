import { z } from "zod";
import { nextBusinessReference } from "@/features/crm/crm.service";
import { ensureFinancialPeriodOpen, financialBalance } from "@/features/finance/finance.service";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { prisma } from "@/lib/prisma";
const schema = z.object({ reason: z.string().trim().min(5).max(1000) });
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let actor: string; try { actor = await requireApiPermission("payments.manage"); } catch (error) { return apiError(error); }
  let raw: unknown; try { raw = await request.json(); } catch { return jsonBodyError(); }
  const parsed = schema.safeParse(raw); if (!parsed.success) return Response.json({ error: "A reversal reason is required." }, { status: 400 });
  const { id } = await params;
  try {
    const payment = await prisma.$transaction(async (tx) => {
      const current = await tx.customerPayment.findUnique({ where: { id }, include: { customer: true, financialAccount: true } });
      if (!current) throw new Error("PAYMENT_NOT_FOUND");
      if (current.status !== "CONFIRMED") throw new Error("PAYMENT_STATE");
      await ensureFinancialPeriodOpen(tx, new Date());
      const balance = await financialBalance(tx, current.financialAccountId);
      if (balance.lt(current.amount)) throw new Error("PAYMENT_REVERSAL_FUNDS");
      const receipt = await tx.commercialDocument.findFirst({ where: { sourceDocumentId: current.id, type: "PAYMENT_RECEIPT" } });
      const reference = await nextBusinessReference(tx, "financial-transaction", "FIN");
      await tx.financialTransaction.create({ data: { reference, financialAccountId: current.financialAccountId, type: "CUSTOMER_REFUND", direction: -1, amount: current.amount, currency: current.currency, sourceType: "customer_payment_reversal", sourceId: current.id, description: `Reversal of ${current.reference}: ${parsed.data.reason}`, createdById: actor } });
      await tx.customerAccountEntry.create({ data: { customerId: current.customerId, documentId: receipt?.id, sourceType: "CUSTOMER_PAYMENT_REVERSAL", sourceId: current.id, direction: 1, amount: current.amount, currency: current.currency, description: `Reversal of payment ${current.reference}: ${parsed.data.reason}` } });
      if (receipt) { await tx.commercialDocument.update({ where: { id: receipt.id }, data: { status: "REVERSED" } }); await tx.commercialDocumentEvent.create({ data: { documentId: receipt.id, actorId: actor, fromStatus: "CONFIRMED", toStatus: "REVERSED", note: parsed.data.reason } }); }
      const reversed = await tx.customerPayment.update({ where: { id }, data: { status: "REVERSED", reversalReason: parsed.data.reason } });
      await tx.auditLog.create({ data: { userId: actor, action: "customer_payment.reversed", entity: "CustomerPayment", entityId: id, metadata: { reference: current.reference, reason: parsed.data.reason, amount: current.amount.toFixed(2) } } });
      return reversed;
    }, { isolationLevel: "Serializable" });
    return Response.json(payment);
  } catch (error) { return apiError(error); }
}
