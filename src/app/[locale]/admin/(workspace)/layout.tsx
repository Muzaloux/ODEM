import "./employee.css";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { AdminSearch } from "@/components/admin-search";
import { AdminMobileNav } from "@/components/admin-mobile-nav";
import { AdminSidebar } from "@/components/admin-sidebar";
import { BrandLockup } from "@/components/brand-lockup";
import { SignOutButton } from "@/components/sign-out-button";
import { adminNavigation, defaultShortcuts, validShortcuts } from "@/lib/admin-navigation";
import { getPermissions } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { Bell } from "lucide-react";

export const metadata: Metadata = { manifest: "/employee.webmanifest" };
export const viewport: Viewport = { themeColor: "#123b35", colorScheme: "light", viewportFit: "cover" };

export default async function AdminLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user) redirect(`/${locale}/admin/login`);
  if (session.user.accountType !== "employee") redirect(`/${locale}/portal`);
  if (session.user.mustChangePassword) redirect(`/${locale}/change-password`);

  const userId = session.user.id;
  const permissionsPromise = getPermissions(userId);
  const [t, permissions, preference, unread] = await Promise.all([
    getTranslations("nav"),
    permissionsPromise,
    prisma.systemSetting.findUnique({ where: { key: `employee.navigation.${userId}` }, select: { value: true } }),
    permissionsPromise.then((allowed) => allowed.has("notifications.view") ?
      prisma.notification.findFirst({ where: { userId, readAt: null }, select: { id: true } }) : null),
  ]);
  const roleNames = session.user.roles;
  const groups = adminNavigation(locale, permissions, t, roleNames);
  const entries = groups.flatMap(({ items }) => items);
  const fr = locale === "fr";

  return <div className="admin-workspace">
    <header className="header admin-header">
      <div className="container admin-header-inner">
        <BrandLockup href={`/${locale}/admin`} />
        <AdminSearch locale={locale} modules={entries} />
        <nav className="admin-user-nav" aria-label={fr ? "Compte" : "Account"}>
          {permissions.has("notifications.view") && <Link className="admin-mobile-icon" href={`/${locale}/admin/notifications`} aria-label={t("notifications")}><Bell size={20} />{unread && <span className="admin-unread-dot" />}</Link>}
          <span className="user-avatar" aria-hidden="true">{session.user.name?.slice(0, 1).toUpperCase() ?? "O"}</span>
          <span className="user-name">{session.user.name}</span>
          <span className="language-switch"><Link href="/en/admin">EN</Link><Link href="/fr/admin">FR</Link></span>
          <SignOutButton href={`/${locale}`} className="sign-out-button">{fr ? "Déconnexion" : "Sign out"}</SignOutButton>
        </nav>
      </div>
    </header>
    <AdminMobileNav locale={locale} name={session.user.name ?? "ODEM"} groups={groups} roleNames={roleNames}
      defaults={defaultShortcuts(roleNames, entries)} saved={Array.isArray(preference?.value) ? validShortcuts(preference.value, entries) : null} unread={Boolean(unread)} />
    <div className="shell">
      <AdminSidebar groups={groups} locale={locale} />
      <main className="content" id="employee-main">{children}</main>
    </div>
  </div>;
}
