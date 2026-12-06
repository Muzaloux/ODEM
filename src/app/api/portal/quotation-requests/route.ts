import { createHash } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { nextBusinessReference } from "@/features/crm/crm.service";
import { canonicalHash } from "@/features/inventory/math";
import { customerApiError, requirePortalAccount } from "@/lib/customer-portal";

const schema = z.object({ message: z.string().trim().max(3000).optional().default("") });

export async function POST(request: Request) {
  try {
    const { session, account, customer } = await requirePortalAccount({ approved: true });
    if (!customer) return Response.json({ error: "An approved business account is required." }, { status: 403 });
    let raw: unknown; try { raw = await request.json(); } catch { raw = {}; }
    const parsed = schema.safeParse(raw); if (!parsed.success) return Response.json({ error: "The note is too long." }, { status: 400 });
    const enquiry = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`quotation-request:${account.id}`})::bigint)`;
      const items = await tx.quotationBasketItem.findMany({ where: { accountId: account.id, variant: { active: true, product: { status: "ACTIVE", publication: "PUBLISHED", publiclyVisible: true } } }, include: { variant: { include: { product: true, baseUnit: true } }, packaging: true } });
      if (!items.length) throw new Error("EMPTY_QUOTATION_BASKET");
      const locale = account.preferredLanguage === "fr" ? "fr" : "en";
      const requestedItems = items.map((item) => ({ productId: item.variant.productId, productName: locale === "fr" ? item.variant.product.nameFr ?? item.variant.product.nameEn : item.variant.product.nameEn, variantId: item.variantId, packagingId: item.packagingId ?? undefined, quantity: item.quantity.toString(), unit: item.packaging ? (locale === "fr" ? item.packaging.nameFr : item.packaging.nameEn) : (locale === "fr" ? item.variant.baseUnit.nameFr : item.variant.baseUnit.nameEn) }));
      const reference = await nextBusinessReference(tx, "enquiry", "ENQ");
      const fingerprint = createHash("sha256").update(canonicalHash({ customerId: customer.id, requestedItems })).digest("hex");
      const created = await tx.businessEnquiry.create({ data: { reference, name: `${session.user.name ?? "Customer"}`.slice(0, 180), organization: customer.tradingName || customer.registeredName, email: session.user.email, telephone: customer.telephone, locale, message: parsed.data.message || (locale === "fr" ? "Demande de devis envoyée depuis l’espace client." : "Quotation request submitted from the customer portal."), requestedItems, customerId: customer.id, fingerprint, source: "CUSTOMER_PORTAL" } });
      await tx.quotationBasketItem.deleteMany({ where: { accountId: account.id } });
      await tx.auditLog.create({ data: { userId: session.user.id, action: "customer.portal.quotation_requested", entity: "BusinessEnquiry", entityId: created.id, metadata: { reference, itemCount: items.length } } });
      const admins = await tx.user.findMany({ where: { active: true, roles: { some: { role: { name: "Super Administrator" } } } }, select: { id: true } });
      if (admins.length) await tx.notification.createMany({ data: admins.map((admin) => ({ userId: admin.id, category: "quotation_request", titleEn: "Customer quotation request", titleFr: "Demande de devis client", bodyEn: `${customer.tradingName || customer.registeredName} submitted a quotation request.`, bodyFr: `${customer.tradingName || customer.registeredName} a envoyé une demande de devis.`, href: "/en/admin/enquiries", entityType: "BusinessEnquiry", entityId: created.id, dedupeKey: `portal-quotation:${created.id}:${admin.id}` })) });
      return created;
    }, { isolationLevel: "Serializable" });
    return Response.json({ reference: enquiry.reference }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "EMPTY_QUOTATION_BASKET") return Response.json({ error: "Add at least one product before requesting a quotation." }, { status: 409 });
    return customerApiError(error);
  }
}
