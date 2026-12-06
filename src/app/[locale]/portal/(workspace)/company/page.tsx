import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export default async function CompanyProfilePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user?.customerId || !session.user.portalAccountId)
    redirect(`/${locale}/portal/status`);
  const [account, user] = await Promise.all([
    prisma.customerPortalAccount.findUnique({
      where: { id: session.user.portalAccountId },
      include: {
        registration: true,
        customer: {
          include: {
            contacts: { where: { active: true, isPrimary: true }, take: 1 },
          },
        },
      },
    }),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { email: true, firstName: true, lastName: true, telephone: true },
    }),
  ]);
  if (!account?.customer) redirect(`/${locale}/portal/status`);
  const fr = locale === "fr";
  const reg = account.registration;
  const customer = account.customer;
  const contact = customer.contacts[0];
  const fields = [
    [
      fr ? "Raison sociale" : "Registered business name",
      customer.registeredName,
    ],
    [fr ? "Nom commercial" : "Trading name", customer.tradingName],
    [fr ? "Type d’activité" : "Business type", reg?.businessType],
    [fr ? "Pays" : "Country", reg?.country],
    [fr ? "Ville" : "City", reg?.city],
    [fr ? "Adresse" : "Business address", reg?.streetAddress],
    ["NIU", reg?.niu],
    ["RCCM", reg?.registrationNumber],
    [
      fr ? "Contact principal" : "Primary contact",
      contact?.fullName || `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim(),
    ],
    [fr ? "E-mail du compte" : "Account email", user?.email],
    [fr ? "Téléphone" : "Telephone", contact?.telephone || reg?.whatsapp || user?.telephone],
  ] as const;
  return (
    <div className="container portal-page">
      <div className="portal-page-heading">
        <div>
          <p className="eyebrow">
            ODEM · {fr ? "INFORMATIONS CLIENT" : "CUSTOMER INFORMATION"}
          </p>
          <h1>{fr ? "Profil de l’entreprise" : "Company profile"}</h1>
          <p>
            {fr
              ? "Informations enregistrées lors de votre demande d’ouverture de compte."
              : "Information recorded when your business account application was submitted."}
          </p>
        </div>
      </div>
      <div className="portal-profile-card">
        <dl className="portal-profile-grid">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value || "—"}</dd>
            </div>
          ))}
        </dl>
        <p className="portal-document-help">
          {fr
            ? "Pour corriger les informations de votre entreprise, contactez l’équipe ODEM."
            : "To update your company information, contact the ODEM team."}{" "}
          <Link href={`/${locale}/contact`}>{fr ? "Contacter ODEM →" : "Contact ODEM →"}</Link>
        </p>
      </div>
    </div>
  );
}
