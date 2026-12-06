import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { BrandLockup } from "@/components/brand-lockup";
import { SignOutButton } from "@/components/sign-out-button";

export default async function CustomerAccountStatusPage({ params }: { params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user) redirect(`/${locale}/login`);
  if (session.user.accountType !== "customer" || !session.user.portalAccountId) redirect(`/${locale}/admin`);
  const account = await prisma.customerPortalAccount.findUnique({ where: { id: session.user.portalAccountId }, include: { registration: true, customer: { select: { status: true } } } });
  if (!account || account.status === "ARCHIVED") redirect(`/${locale}/login`);
  if (account.status === "APPROVED" && account.customerId && account.customer?.status === "ACTIVE") redirect(`/${locale}/portal`);
  const fr = locale === "fr";
  const effectiveStatus = account.status === "APPROVED" && account.customer?.status !== "ACTIVE" ? "SUSPENDED" : account.status;
  const details = effectiveStatus === "PENDING_APPROVAL"
    ? [fr ? "Votre compte professionnel a bien été créé." : "Your business account has been created.", fr ? "Notre équipe commerciale examine votre demande. Le catalogue professionnel sera disponible après approbation." : "Our commercial team is reviewing your application. The business catalogue will be available after approval."]
      : effectiveStatus === "REJECTED"
      ? [fr ? "Votre demande n’a pas été approuvée." : "Your application was not approved.", account.rejectionReason || (fr ? "Contactez l’équipe commerciale si vous souhaitez en discuter." : "Contact the commercial team if you would like to discuss the decision.")]
      : [fr ? "L’accès professionnel de ce compte est suspendu." : "Business access for this account is suspended.", fr ? "Contactez l’équipe commerciale d’ODEM pour toute question." : "Contact the ODEM commercial team if you have questions."];
  return <main className="auth-screen"><section className="form login-card portal-status-card"><BrandLockup href={`/${locale}`} subtitle={fr ? "Espace client professionnel" : "Business customer portal"}/><span className={`portal-status-badge status-${effectiveStatus.toLowerCase()}`}>{effectiveStatus === "PENDING_APPROVAL" ? (fr ? "En cours d’examen" : "Pending review") : effectiveStatus === "REJECTED" ? (fr ? "Demande refusée" : "Application declined") : (fr ? "Accès suspendu" : "Access suspended")}</span><h1>{effectiveStatus === "PENDING_APPROVAL" ? (fr ? "Votre compte est en cours d’examen" : "Your account is under review") : details[0]}</h1><p className="muted">{details[1]}</p>{effectiveStatus === "REJECTED" || effectiveStatus === "SUSPENDED" ? <Link className="button registration-return" href={`/${locale}/contact`}>{fr ? "Contacter ODEM" : "Contact ODEM"}</Link> : null}<p className="portal-status-meta">{fr ? "Compte associé à" : "Account email"}: {session.user.email}</p><SignOutButton href={`/${locale}`} className="portal-signout">{fr ? "Se déconnecter" : "Sign out"}</SignOutButton></section></main>;
}
