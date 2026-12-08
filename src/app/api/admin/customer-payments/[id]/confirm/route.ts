import { Prisma } from "@/generated/prisma/client";
import { nextBusinessReference } from "@/features/crm/crm.service";
import { ensureFinancialPeriodOpen, financialBalance } from "@/features/finance/finance.service";
import { apiError, requireApiPermission } from "@/lib/api-security";
import { archiveAtIssue, freezeDocumentIdentity } from "@/features/documents/archive";
import { prisma } from "@/lib/prisma";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  let actor: string; try { actor = await requireApiPermission("payments.manage"); } catch (error) { return apiError(error); }
  const { id } = await params;
  try {
    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.customerPayment.findUnique({ where: { id }, include: { customer: true, financialAccount: true, allocations: true } });
      if (!payment) throw new Error("PAYMENT_NOT_FOUND");
      if (payment.status !== "DRAFT") throw new Error("PAYMENT_STATE");
      if (!payment.financialAccount.active || payment.financialAccount.currency !== payment.currency) throw new Error("PAYMENT_ACCOUNT_INVALID");
      await ensureFinancialPeriodOpen(tx, payment.receivedAt);
      const invoiceReferences = new Map<string, string>();
      for (const allocation of payment.allocations) {
        const invoice = await tx.commercialDocument.findFirst({ where: { id: allocation.invoiceId, type: "INVOICE", status: "ISSUED", customerId: payment.customerId } });
        if (!invoice) throw new Error("PAYMENT_INVOICE_INVALID");
        invoiceReferences.set(invoice.id, invoice.reference);
        const prior = await tx.customerPaymentAllocation.findMany({ where: { invoiceId: invoice.id, payment: { status: "CONFIRMED" } }, select: { amount: true } });
        const alreadyAllocated = prior.reduce((sum, row) => sum.add(row.amount), new Prisma.Decimal(0));
        if (allocation.amount.gt(invoice.total.sub(alreadyAllocated))) throw new Error("PAYMENT_ALLOCATION_EXCEEDS_BALANCE");
      }
      const balance = await financialBalance(tx, payment.financialAccountId);
      const reference = await nextBusinessReference(tx, "financial-transaction", "FIN");
      await tx.financialTransaction.create({ data: { reference, financialAccountId: payment.financialAccountId, type: "CUSTOMER_RECEIPT", direction: 1, amount: payment.amount, currency: payment.currency, occurredAt: payment.receivedAt, sourceType: "customer_payment", sourceId: payment.id, externalReference: payment.externalReference, description: `Customer payment ${payment.reference}`, createdById: actor } });
      const year = payment.receivedAt.getFullYear();
      const sequence = await tx.documentSequence.upsert({ where: { documentType_issuanceYear: { documentType: "PAYMENT_RECEIPT", issuanceYear: year } }, create: { documentType: "PAYMENT_RECEIPT", issuanceYear: year, prefix: "RCT", nextNumber: 2 }, update: { nextNumber: { increment: 1 } } });
      const receiptRef = `${sequence.prefix}-${year}-${String(sequence.nextNumber - 1).padStart(6, "0")}`;
      const snapshot = await freezeDocumentIdentity(tx, { schemaVersion: 1, receipt: { paymentReference: payment.reference, method: payment.method, receivedAt: payment.receivedAt.toISOString(), externalReference: payment.externalReference }, customer: { reference: payment.customer.reference, registeredName: payment.customer.registeredName, contact: payment.customer.primaryContactName, email: payment.customer.email, telephone: payment.customer.telephone } });
      const receipt = await tx.commercialDocument.create({ data: { reference: receiptRef, type: "PAYMENT_RECEIPT", status: "CONFIRMED", currency: payment.currency, customerId: payment.customerId, sourceDocumentId: payment.id, snapshot, lines: payment.allocations.map((a) => ({ invoiceReference: invoiceReferences.get(a.invoiceId) ?? "", amount: a.amount.toFixed(2) })), subtotal: payment.amount, taxTotal: 0, total: payment.amount, createdById: actor, issuedAt: new Date() } });
      await tx.commercialDocumentEvent.create({ data: { documentId: receipt.id, actorId: actor, toStatus: "CONFIRMED", note: `Receipt for customer payment ${payment.reference}.` } });
      await tx.customerAccountEntry.create({ data: { customerId: payment.customerId, documentId: receipt.id, sourceType: "CUSTOMER_PAYMENT", sourceId: payment.id, direction: -1, amount: payment.amount, currency: payment.currency, description: `Receipt ${receipt.reference}` } });
      const confirmed = await tx.customerPayment.update({ where: { id }, data: { status: "CONFIRMED", confirmedAt: new Date() } });
      await tx.auditLog.create({ data: { userId: actor, action: "customer_payment.confirmed", entity: "CustomerPayment", entityId: id, metadata: { reference: payment.reference, receipt: receipt.reference, balanceBefore: balance.toFixed(2), amount: payment.amount.toFixed(2) } } });
      return { payment: confirmed, receipt };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    const pdfStatus = await archiveAtIssue(result.receipt, actor);
    return Response.json({ ...result, pdfStatus });
  } catch (error) { return apiError(error); }
}
