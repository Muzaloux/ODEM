import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { requirePortalAccount, customerApiError } from "@/lib/customer-portal";
import { prisma } from "@/lib/prisma";

const schema = z.object({ subject: z.string().trim().min(4).max(120), message: z.string().trim().min(15).max(3000), locale: z.enum(["en", "fr"]) });

export async function POST(request: Request) {
  try {
    const { session, customer } = await requirePortalAccount({ approved: true });
    if (!customer) return Response.json({ error: "Customer account required." }, { status: 403 });
    const form = await request.formData();
    const parsed = schema.safeParse({ subject: form.get("subject"), message: form.get("message"), locale: form.get("locale") });
    if (!parsed.success) return Response.json({ error: "Enter a subject and message." }, { status: 400 });
    const { subject, message, locale } = parsed.data;
    const reference = `SUP-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`;
    const fingerprint = createHash("sha256").update(`customer-support:${session.user.id}:${reference}`).digest("hex");
    await prisma.businessEnquiry.create({ data: { reference, name: session.user.name ?? customer.tradingName ?? customer.registeredName, organization: customer.tradingName || customer.registeredName, email: session.user.email, telephone: customer.telephone, locale, message: `${subject}\n\n${message}`, requestedItems: [], customerId: customer.id, fingerprint, source: "CUSTOMER_PORTAL_SUPPORT" } });
    return Response.redirect(new URL(`/${locale}/portal/support?sent=1`, request.url), 303);
  } catch (error) { return customerApiError(error); }
}
