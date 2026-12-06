import { createHash } from "node:crypto";
import { z } from "zod";
import { requirePortalAccount, customerApiError, rejectCrossOriginForm } from "@/lib/customer-portal";
import { prisma } from "@/lib/prisma";
import { nextBusinessReference } from "@/features/crm/crm.service";

const schema = z.object({ subject: z.string().trim().min(4).max(120), message: z.string().trim().min(15).max(3000), locale: z.enum(["en", "fr"]) });

export async function POST(request: Request) {
  try {
    const originError = rejectCrossOriginForm(request);
    if (originError) return originError;
    const { session, customer } = await requirePortalAccount({ approved: true });
    if (!customer) return Response.json({ error: "Customer account required." }, { status: 403 });
    const form = await request.formData();
    const parsed = schema.safeParse({ subject: form.get("subject"), message: form.get("message"), locale: form.get("locale") });
    if (!parsed.success) return Response.json({ error: "Enter a subject and message." }, { status: 400 });
    const { subject, message, locale } = parsed.data;
    const recentRequestCount = await prisma.businessEnquiry.count({ where: { customerId: customer.id, source: "CUSTOMER_PORTAL_SUPPORT", createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } } });
    if (recentRequestCount >= 5) return Response.json({ error: "Please wait before sending another support request." }, { status: 429, headers: { "Cache-Control": "private, no-store" } });
    const enquiry = await prisma.$transaction(async (tx) => {
      const reference = await nextBusinessReference(tx, "enquiry", "ENQ");
      const fingerprint = createHash("sha256").update(`customer-support:${session.user.id}:${reference}`).digest("hex");
      const created = await tx.businessEnquiry.create({ data: { reference, name: session.user.name ?? customer.tradingName ?? customer.registeredName, organization: customer.tradingName || customer.registeredName, email: session.user.email, telephone: customer.telephone, locale, message: `${subject}\n\n${message}`, requestedItems: [], customerId: customer.id, fingerprint, source: "CUSTOMER_PORTAL_SUPPORT" } });
      const admins = await tx.user.findMany({ where: { active: true, roles: { some: { role: { name: "Super Administrator" } } } }, select: { id: true } });
      if (admins.length) await tx.notification.createMany({ data: admins.map((admin) => ({ userId: admin.id, category: "customer_support", titleEn: "Customer support request", titleFr: "Demande d’assistance client", bodyEn: `${customer.tradingName || customer.registeredName} sent a support request (${reference}).`, bodyFr: `${customer.tradingName || customer.registeredName} a envoyé une demande d’assistance (${reference}).`, href: "/en/admin/enquiries", entityType: "BusinessEnquiry", entityId: created.id, dedupeKey: `portal-support:${created.id}:${admin.id}` })) });
      return created;
    }, { isolationLevel: "Serializable" });
    return Response.redirect(new URL(`/${locale}/portal/support?sent=1&ref=${encodeURIComponent(enquiry.reference)}`, request.url), 303);
  } catch (error) { return customerApiError(error); }
}
