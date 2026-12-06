import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";
import { CustomerRegistrationReview } from "@/components/customer-registration-review";

export default async function CustomerApprovalsPage({ params }: { params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user) redirect(`/${locale}/admin/login`);
  if (!(await hasPermission(session.user.id, "customers.portal.approvals.view"))) redirect(`/${locale}/admin`);
  const items = await prisma.customerPortalAccount.findMany({ where: { status: "PENDING_APPROVAL", registration: { isNot: null } }, orderBy: { createdAt: "asc" }, take: 100, include: { user: { select: { firstName: true, lastName: true, email: true, telephone: true, jobTitle: true } }, registration: true } });
  const fr = locale === "fr";
  return <><p className="muted">{fr ? "Clients / Approbations" : "Customers / Applications"}</p><h1>{fr ? "Demandes de comptes professionnels" : "Business account applications"}</h1><p className="muted">{fr ? "Vérifiez les informations de l’entreprise. L’approbation active le profil client sans accorder de crédit ni de remise négociée." : "Review the business details. Approval activates the customer profile but does not grant credit or negotiated discounts."}</p><CustomerRegistrationReview locale={locale} initialItems={items.flatMap((item) => item.registration ? [{ id: item.id, registeredName: item.registration.registeredName, businessType: item.registration.businessType, country: item.registration.country, city: item.registration.city, streetAddress: item.registration.streetAddress, niu: item.registration.niu, registrationNumber: item.registration.registrationNumber, expectedRequirements: item.registration.expectedRequirements, createdAt: item.createdAt.toISOString(), user: { ...item.user, whatsapp: item.registration.whatsapp } }] : [])}/></>;
}
