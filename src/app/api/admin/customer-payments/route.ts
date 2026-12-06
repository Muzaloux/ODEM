import { Prisma } from "@/generated/prisma/client";
import { customerPaymentSchema } from "@/features/sales/payment-validation";
import { nextBusinessReference } from "@/features/crm/crm.service";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { prisma } from "@/lib/prisma";

export async function GET() { try { await requireApiPermission("payments.manage"); const items = await prisma.customerPayment.findMany({ include: { customer: { select: { reference: true, registeredName: true } }, allocations: { include: { invoice: { select: { reference: true } } } }, financialAccount: { select: { name: true, currency: true } } }, orderBy: { createdAt: "desc" }, take: 100 }); return Response.json({ items }); } catch (error) { return apiError(error); } }
export async function POST(request: Request) {
  let actor: string; try { actor = await requireApiPermission("payments.manage"); } catch (error) { return apiError(error); }
  let raw: unknown; try { raw = await request.json(); } catch { return jsonBodyError(); }
  const parsed = customerPaymentSchema.safeParse(raw); if (!parsed.success) return Response.json({ error: "Invalid customer payment.", issues: parsed.error.flatten() }, { status: 400 });
  try {
    const data = parsed.data; const amount = new Prisma.Decimal(data.amount); const allocations = data.allocations.map((x) => ({ invoiceId: x.invoiceId, amount: new Prisma.Decimal(x.amount) }));
    if (amount.lte(0) || allocations.some((x) => x.amount.lte(0)) || new Set(allocations.map((x) => x.invoiceId)).size !== allocations.length || allocations.reduce((s, x) => s.add(x.amount), new Prisma.Decimal(0)).gt(amount)) return Response.json({ error: "Payment and allocations must be positive, unique per invoice, and allocations cannot exceed payment amount." }, { status: 400 });
    const [customer, account] = await Promise.all([prisma.customer.findUnique({ where: { id: data.customerId } }), prisma.financialAccount.findUnique({ where: { id: data.financialAccountId } })]);
    if (!customer) return Response.json({ error: "Customer not found." }, { status: 404 });
    if (!account?.active || account.currency !== data.currency.toUpperCase()) return Response.json({ error: "Choose an active financial account in the payment currency." }, { status: 409 });
    const invoices = allocations.length ? await prisma.commercialDocument.findMany({ where: { id: { in: allocations.map((x) => x.invoiceId) }, customerId: customer.id, currency: data.currency.toUpperCase(), type: "INVOICE", status: "ISSUED" }, select: { id: true } }) : [];
    if (invoices.length !== allocations.length) return Response.json({ error: "Every allocation must reference an issued invoice for this customer." }, { status: 409 });
    const payment = await prisma.$transaction(async (tx) => {
      const reference = await nextBusinessReference(tx, "customer-payment", "CPAY");
      const created = await tx.customerPayment.create({ data: { reference, customerId: customer.id, financialAccountId: account.id, method: data.method, amount, currency: data.currency.toUpperCase(), receivedAt: data.receivedAt, externalReference: data.externalReference, notes: data.notes, createdById: actor, allocations: { create: allocations } } });
      await tx.auditLog.create({ data: { userId: actor, action: "customer_payment.recorded", entity: "CustomerPayment", entityId: created.id, metadata: { reference, amount: amount.toFixed(2), currency: created.currency, status: "DRAFT" } } });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return Response.json(payment, { status: 201 });
  } catch (error) { return apiError(error); }
}
