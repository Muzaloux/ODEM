import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/api-security";
import { requireApiPermission } from "@/lib/api-security";
import { nextBusinessReference } from "@/features/crm/crm.service";
import { InventoryError } from "@/features/inventory/errors";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actorId = await requireApiPermission("customers.portal.approvals.manage");
    const { id } = await params;
    const account = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`portal-approval:${id}`})::bigint)`;
      const current = await tx.customerPortalAccount.findUnique({ where: { id }, include: { registration: true, user: true } });
      if (!current || !current.registration) throw new InventoryError("REGISTRATION_NOT_FOUND", "Customer registration not found.", 404);
      if (current.status !== "PENDING_APPROVAL") throw new InventoryError("REGISTRATION_STATE", "This registration has already been reviewed.", 409);
      const registration = current.registration;
      const categoryTerms: Record<string, string> = { SUPERMARKET: "Supermarket", RETAILER: "Retailer", WHOLESALER: "Wholesaler", DISTRIBUTOR: "Distributor", PETROL_STATION: "Petrol station", CONVENIENCE_STORE: "Retailer", HOTEL: "Corporate organization", RESTAURANT: "Corporate organization", CORPORATE: "Corporate organization", OTHER: "Other" };
      const category = await tx.customerCategory.findFirst({ where: { active: true, nameEn: categoryTerms[registration.businessType] }, select: { id: true } });
      const customer = await tx.customer.create({ data: { reference: await nextBusinessReference(tx, "customer", "CUS"), entityType: "ORGANIZATION", registeredName: registration.registeredName, categoryId: category?.id, status: "ACTIVE", primaryContactName: `${current.user.firstName} ${current.user.lastName}`, telephone: current.user.telephone, whatsapp: registration.whatsapp, email: current.user.email, niu: registration.niu, rccm: registration.registrationNumber, country: registration.country, city: registration.city, streetAddress: registration.streetAddress, industry: registration.businessType, acquisitionSource: "CUSTOMER_PORTAL", pricingTier: "RETAIL", createdById: actorId } });
      const updated = await tx.customerPortalAccount.update({ where: { id }, data: { customerId: customer.id, status: "APPROVED", approvedAt: new Date() } });
      await tx.auditLog.create({ data: { userId: actorId, action: "customer.portal.approved", entity: "CustomerPortalAccount", entityId: id, metadata: { customerId: customer.id, reference: customer.reference } } });
      await tx.notification.create({ data: { userId: current.userId, category: "account_approval", titleEn: "Your ODEM business account is approved", titleFr: "Votre compte professionnel ODEM est approuvé", bodyEn: "You can now sign in to browse the business catalogue and submit quotation requests.", bodyFr: "Vous pouvez maintenant accéder au catalogue professionnel et envoyer des demandes de devis.", href: "/en/portal", entityType: "CustomerPortalAccount", entityId: id, dedupeKey: `account-approved:${id}` } });
      return updated;
    }, { isolationLevel: "Serializable" });
    return Response.json({ id: account.id, status: account.status });
  } catch (error) { return apiError(error); }
}
