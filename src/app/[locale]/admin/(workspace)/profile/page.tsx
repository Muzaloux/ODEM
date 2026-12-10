import Link from "next/link";
import { auth } from "@/auth";
import { EmployeeProfileForm } from "@/components/employee-profile-form";
import { SignOutButton } from "@/components/sign-out-button";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";

export default async function ProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user || session.user.accountType !== "employee") redirect(`/${locale}/admin/login`);
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { firstName: true, lastName: true, email: true, telephone: true } });
  if (!user) redirect(`/${locale}/admin/login`);
  const fr = locale === "fr";
  return <><p className="muted">{fr ? "Compte employé" : "Employee account"}</p><h1>{fr ? "Mon profil" : "My profile"}</h1>
    <EmployeeProfileForm locale={locale} {...user} role={session.user.roles.join(" · ") || (fr ? "Employé" : "Employee")} />
    <section className="panel"><h2>{fr ? "Sécurité et préférences" : "Security and preferences"}</h2><div className="employee-actions"><Link className="button secondary" href={`/${locale}/change-password`}>{fr ? "Changer le mot de passe" : "Change password"}</Link><Link className="button secondary" href={`/${locale}/admin/settings#notifications`}>{fr ? "Notifications" : "Notifications"}</Link><Link className="button secondary" href={`/${locale}/admin/settings#navigation`}>{fr ? "Navigation" : "Navigation preferences"}</Link><SignOutButton className="button" href={`/${locale}`}>{fr ? "Déconnexion" : "Sign out"}</SignOutButton></div></section>
  </>;
}
