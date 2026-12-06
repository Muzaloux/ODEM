import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export default async function PortalSettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user?.portalAccountId) redirect(`/${locale}/portal/status`);
  const [account, user] = await Promise.all([prisma.customerPortalAccount.findUnique({ where: { id: session.user.portalAccountId }, select: { preferredLanguage: true } }), prisma.user.findUnique({ where: { id: session.user.id }, select: { email: true } })]);
  const fr = locale === "fr";
  return <div className="container portal-page"><div className="portal-page-heading"><div><p className="eyebrow">ODEM · {fr ? "PRÉFÉRENCES" : "PREFERENCES"}</p><h1>{fr ? "Paramètres" : "Settings"}</h1><p>{fr ? "Gérez vos préférences de portail." : "Manage your customer portal preferences."}</p></div></div><section className="portal-profile-card"><h2>{fr ? "Langue préférée" : "Preferred language"}</h2><form className="portal-settings-form" action="/api/portal/settings" method="post"><label htmlFor="preferredLanguage">{fr ? "Langue de communication" : "Portal language"}</label><select id="preferredLanguage" name="preferredLanguage" defaultValue={account?.preferredLanguage || "en"}><option value="en">English</option><option value="fr">Français</option></select><button className="portal-primary-button" type="submit">{fr ? "Enregistrer" : "Save preference"}</button></form><hr/><h2>{fr ? "Sécurité du compte" : "Account security"}</h2><p>{fr ? "Connecté avec" : "Signed in as"} <strong>{user?.email}</strong></p><p className="portal-document-help">{fr ? "Pour modifier votre adresse e-mail ou votre mot de passe, contactez l’équipe ODEM afin qu’elle vérifie votre demande." : "To change your email address or password, contact ODEM so the team can verify your request."}</p><a href={`/${locale}/portal/support`}>{fr ? "Contacter l’équipe →" : "Contact the team →"}</a></section></div>;
}
