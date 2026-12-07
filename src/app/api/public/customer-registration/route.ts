import { createHash } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  registeredName: z.string().trim().min(2).max(180),
  businessType: z.enum(["SUPERMARKET", "RETAILER", "WHOLESALER", "DISTRIBUTOR", "PETROL_STATION", "CONVENIENCE_STORE", "HOTEL", "RESTAURANT", "CORPORATE", "OTHER"]),
  whatsapp: z.string().trim().max(40).optional().or(z.literal("")),
  country: z.string().trim().min(2).max(100).default("Cameroon"),
  city: z.string().trim().min(2).max(100),
  streetAddress: z.string().trim().min(5).max(1000),
  niu: z.string().trim().max(80).optional().or(z.literal("")),
  registrationNumber: z.string().trim().max(100).optional().or(z.literal("")),
  expectedRequirements: z.string().trim().max(1000).optional().or(z.literal("")),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(254),
  telephone: z.string().trim().min(6).max(40),
  jobTitle: z.string().trim().max(100).optional().or(z.literal("")),
  preferredLanguage: z.enum(["en", "fr"]).default("en"),
  password: z.string().min(12).max(256).regex(/[a-z]/).regex(/[A-Z]/).regex(/[0-9]/).regex(/[^A-Za-z0-9]/),
  acceptedPrivacy: z.literal(true),
  acceptedTerms: z.literal(true),
});

function genericResponse() {
  return Response.json({ message: "If this email can be registered, the application has been received. The commercial team will review it." }, { status: 202 });
}

export async function POST(request: Request) {
  let raw: unknown;
  try { raw = await request.json(); } catch { return Response.json({ error: "Invalid registration details." }, { status: 400 }); }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return Response.json({ error: "Please review the required registration details.", issues: parsed.error.flatten() }, { status: 400 });

  const data = parsed.data;
  const email = data.email.toLowerCase();
  const ip = request.headers.get("x-nf-client-connection-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const emailKey = `registration-email:${createHash("sha256").update(email).digest("hex")}`;
  const ipKey = `registration-ip:${createHash("sha256").update(ip).digest("hex")}`;
  const allowed = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${emailKey})::bigint)`;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${ipKey})::bigint)`;
    const [emailCount, ipCount] = await Promise.all([
      tx.loginAttempt.count({ where: { key: emailKey, attemptedAt: { gt: new Date(Date.now() - 24 * 60 * 60_000) } } }),
      tx.loginAttempt.count({ where: { key: ipKey, attemptedAt: { gt: new Date(Date.now() - 60 * 60_000) } } }),
    ]);
    if (emailCount >= 5 || ipCount >= 10) return false;
    await tx.loginAttempt.createMany({ data: [{ key: emailKey, succeeded: false }, { key: ipKey, succeeded: false }] });
    return true;
  }).catch(() => false);
  if (!allowed) return genericResponse();

  try {
    const supabaseAdmin = createAdminClient();
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({ email, password: data.password, email_confirm: true, user_metadata: { first_name: data.firstName, last_name: data.lastName } });
    if (authError) return genericResponse();
    try {
      const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { firstName: data.firstName, lastName: data.lastName, email, telephone: data.telephone, jobTitle: data.jobTitle || null, passwordHash: null, supabaseUserId: authData.user.id, portalAccount: { create: {
        preferredLanguage: data.preferredLanguage,
        registration: { create: { registeredName: data.registeredName, businessType: data.businessType, whatsapp: data.whatsapp || null, country: data.country, city: data.city, streetAddress: data.streetAddress, niu: data.niu || null, registrationNumber: data.registrationNumber || null, expectedRequirements: data.expectedRequirements || null, acceptedPrivacyAt: new Date(), acceptedTermsAt: new Date() } },
      } } }, include: { portalAccount: true } });
      const portalAccountId = user.portalAccount?.id;
      await tx.auditLog.create({ data: { userId: user.id, action: "customer.portal.registered", entity: "CustomerRegistration", entityId: portalAccountId, metadata: { email, preferredLanguage: data.preferredLanguage } } });
      const admins = await tx.user.findMany({ where: { active: true, roles: { some: { role: { name: "Super Administrator" } } } }, select: { id: true } });
      if (admins.length && portalAccountId) await tx.notification.createMany({ data: admins.map((admin) => ({ userId: admin.id, category: "customer_registration", titleEn: "Customer account awaiting review", titleFr: "Compte client en attente d’examen", bodyEn: `A new business account application from ${data.registeredName} is awaiting review.`, bodyFr: `Une nouvelle demande de compte professionnel de ${data.registeredName} attend un examen.`, href: "/en/admin/customers/approvals", entityType: "CustomerPortalAccount", entityId: portalAccountId, dedupeKey: `customer-registration:${portalAccountId}:${admin.id}` })) });
      return user;
      }, { isolationLevel: "Serializable" });
      void created;
    } catch (error) {
      await supabaseAdmin.auth.admin.deleteUser(authData.user.id);
      throw error;
    }
    return genericResponse();
  } catch {
    // Email uniqueness and rate limiting intentionally share the same public response.
    return genericResponse();
  }
}
