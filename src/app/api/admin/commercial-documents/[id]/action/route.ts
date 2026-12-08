import { Prisma } from "@/generated/prisma/client";
import { apiError, jsonBodyError } from "@/lib/api-security";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { archiveAtIssue, freezeDocumentIdentity } from "@/features/documents/archive";
import { InventoryError } from "@/features/inventory/errors";
import { auth } from "@/auth";

const actions = ["ISSUE", "ACCEPT", "REJECT", "CANCEL", "CREATE_INVOICE"] as const;
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth(); if (!session?.user || session.user.accountType !== "employee") return Response.json({ error: "Sign in to continue." }, { status: 401 });
  if (session.user.mustChangePassword) return Response.json({ error: "Change your temporary password before continuing." }, { status: 403 });
  let body: unknown; try { body = await request.json(); } catch { return jsonBodyError(); }
  const action = (body as { action?: string })?.action; if (!actions.includes(action as typeof actions[number])) return Response.json({ error: "Unsupported document action." }, { status: 400 });
  const { id } = await params;
  try {
    const doc = await prisma.commercialDocument.findUnique({ where: { id } });
    if (!doc) return Response.json({ error: "Document not found." }, { status: 404 });
    const permission = action === "CREATE_INVOICE" ? "invoices.create" : doc.type === "QUOTATION" ? "quotations.manage" : doc.type === "SALES_ORDER" ? "orders.manage" : "invoices.approve";
    if (!(await hasPermission(session.user.id, permission))) return Response.json({ error: "You do not have permission to perform this action.", code: "FORBIDDEN" }, { status: 403 });
    if (action === "ISSUE" && !["QUOTATION", "PROFORMA", "INVOICE", "SALES_ORDER"].includes(doc.type)) {
      return Response.json({ error: "Use the original workflow to issue this document type." }, { status: 409 });
    }
    if (action === "CREATE_INVOICE") {
      if (doc.type !== "SALES_ORDER" || doc.status !== "ISSUED" || !doc.customerId) return Response.json({ error: "Only an open sales order can be invoiced." }, { status: 409 });
      const existing = await prisma.commercialDocument.findFirst({ where: { sourceDocumentId: doc.id, type: "INVOICE", status: { not: "CANCELLED" } }, select: { reference: true } });
      if (existing) return Response.json({ error: `This order already has invoice ${existing.reference}.`, code: "ORDER_ALREADY_INVOICED" }, { status: 409 });
      const invoice = await prisma.$transaction(async (tx) => {
        const claimed = await tx.commercialDocument.updateMany({ where: { id: doc.id, type: "SALES_ORDER", status: "ISSUED", invoicedAt: null }, data: { invoicedAt: new Date() } });
        if (claimed.count !== 1) throw new Error("ORDER_ALREADY_INVOICED");
        const year = new Date().getFullYear(); const seq = await tx.documentSequence.upsert({ where: { documentType_issuanceYear: { documentType: "INVOICE", issuanceYear: year } }, create: { documentType: "INVOICE", issuanceYear: year, prefix: "INV", nextNumber: 2 }, update: { nextNumber: { increment: 1 } } });
        const reference = `${seq.prefix}-${year}-${String(seq.nextNumber - 1).padStart(6, "0")}`;
        const created = await tx.commercialDocument.create({ data: { reference, type: "INVOICE", status: "DRAFT", currency: doc.currency, customerId: doc.customerId, sourceDocumentId: doc.id, snapshot: doc.snapshot as Prisma.InputJsonValue, lines: doc.lines as Prisma.InputJsonValue, subtotal: doc.subtotal, discountTotal: doc.discountTotal, taxTotal: doc.taxTotal, total: doc.total, createdById: session.user.id } });
        await tx.commercialDocumentEvent.create({ data: { documentId: created.id, actorId: session.user.id, toStatus: "DRAFT", note: `Created from sales order ${doc.reference}; original price and tax snapshots retained.` } });
        await tx.auditLog.create({ data: { userId: session.user.id, action: "invoice.created_from_sales_order", entity: "CommercialDocument", entityId: created.id, metadata: { reference, sourceDocumentId: doc.id } } });
        return created;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return Response.json({ invoice }, { status: 201 });
    }
    const selected = action as Exclude<typeof actions[number], "CREATE_INVOICE">;
    if (doc.status !== "DRAFT" && !(doc.type === "QUOTATION" && doc.status === "ISSUED" && selected === "ACCEPT")) return Response.json({ error: "Document is not in a state for this action." }, { status: 409 });
    const status = selected === "ISSUE" ? "ISSUED" : selected === "ACCEPT" ? "ACCEPTED" : selected === "REJECT" ? "REJECTED" : "CANCELLED";
    if (selected === "ISSUE" && doc.type === "INVOICE") {
      const snapshot = doc.snapshot as { taxStatus?: string };
      if (snapshot.taxStatus !== "CONFIGURED") return Response.json({ error: "Configure tax classification and rates for every invoice line before issuing this invoice.", code: "TAX_CONFIGURATION_REQUIRED" }, { status: 409 });
    }
    const result = await prisma.$transaction(async (tx) => {
      const related = selected === "ISSUE" && doc.sourceDocumentId ? await tx.commercialDocument.findUnique({ where: { id: doc.sourceDocumentId }, select: { reference: true } }) : null;
      if (selected === "ISSUE" && !doc.customerId) throw new InventoryError("DOCUMENT_CUSTOMER_REQUIRED", "Select a customer before issuing this document.", 409);
      const snapshot = selected === "ISSUE" ? await freezeDocumentIdentity(tx, doc.snapshot, {
        requireIdentity: true, additions: related ? { relatedReference: related.reference } : undefined,
      }) : undefined;
      const changed = await tx.commercialDocument.updateMany({ where: { id, status: doc.status }, data: { snapshot, status, issuedAt: selected === "ISSUE" ? new Date() : undefined } });
      if (changed.count !== 1) throw new Error("DOCUMENT_STATE_CONFLICT");
      const updated = await tx.commercialDocument.findUniqueOrThrow({ where: { id } });
      await tx.commercialDocumentEvent.create({ data: { documentId: id, actorId: session.user.id, fromStatus: doc.status, toStatus: status } });
      if (selected === "ISSUE" && doc.type === "INVOICE" && doc.customerId) await tx.customerAccountEntry.create({ data: { customerId: doc.customerId, documentId: doc.id, sourceType: "INVOICE", sourceId: doc.id, direction: 1, amount: doc.total, currency: doc.currency, description: `Invoice ${doc.reference}` } });
      await tx.auditLog.create({ data: { userId: session.user.id, action: `commercial_document.${selected.toLowerCase()}`, entity: "CommercialDocument", entityId: doc.id, metadata: { reference: doc.reference, from: doc.status, to: status } } });
      if (selected === "ACCEPT" && doc.type === "QUOTATION" && doc.customerId) {
        const year = new Date().getFullYear();
        const sequence = await tx.documentSequence.upsert({ where: { documentType_issuanceYear: { documentType: "SALES_ORDER", issuanceYear: year } }, create: { documentType: "SALES_ORDER", issuanceYear: year, prefix: "SO", nextNumber: 2 }, update: { nextNumber: { increment: 1 } } });
        const reference = `${sequence.prefix}-${year}-${String(sequence.nextNumber - 1).padStart(6, "0")}`;
        const order = await tx.commercialDocument.create({ data: { reference, type: "SALES_ORDER", status: "ISSUED", currency: doc.currency, customerId: doc.customerId, sourceDocumentId: doc.id, snapshot: await freezeDocumentIdentity(tx, doc.snapshot, { additions: { relatedReference: doc.reference } }), lines: doc.lines as Prisma.InputJsonValue, subtotal: doc.subtotal, discountTotal: doc.discountTotal, taxTotal: doc.taxTotal, total: doc.total, createdById: session.user.id, issuedAt: new Date() } });
        await tx.commercialDocumentEvent.create({ data: { documentId: order.id, actorId: session.user.id, toStatus: "ISSUED", note: `Created from accepted quotation ${doc.reference}.` } });
        await tx.auditLog.create({ data: { userId: session.user.id, action: "commercial_document.created_from_quotation", entity: "CommercialDocument", entityId: order.id, metadata: { reference, sourceDocumentId: doc.id } } });
        return { quotation: updated, salesOrder: order };
      }
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    const issued = "salesOrder" in result ? result.salesOrder : selected === "ISSUE" ? result : null;
    const pdfStatus = issued ? await archiveAtIssue(issued, session.user.id) : undefined;
    return Response.json({ ...result, ...(pdfStatus ? { pdfStatus } : {}) });
  } catch (error) { return apiError(error); }
}
