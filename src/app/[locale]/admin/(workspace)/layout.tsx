import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getPermissions } from "@/lib/permissions";
import { getTranslations } from "next-intl/server";
import { AdminSearch } from "@/components/admin-search";
import { BrandLockup } from "@/components/brand-lockup";
import { SignOutButton } from "@/components/sign-out-button";

export default async function AdminLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user) redirect(`/${locale}/admin/login`);
  if (session.user.accountType !== "employee") redirect(`/${locale}/portal`);
  if (session.user.mustChangePassword) redirect(`/${locale}/change-password`);
  const [t, permissions] = await Promise.all([getTranslations("nav"), getPermissions(session.user.id)]);
  const groups = [
    { title: frTitle(locale, "overview"), items: [["overview", `/${locale}/admin`, "dashboard.view"], ["notifications", `/${locale}/admin/notifications`, "notifications.view"], ["customerApprovals", `/${locale}/admin/customers/approvals`, "customers.portal.approvals.view"], ["followUps", `/${locale}/admin/tasks`, "crm.tasks.view"]] },
    { title: frTitle(locale, "commercial"), items: [["customers", `/${locale}/admin/customers`, "customers.view"], ["leads", `/${locale}/admin/leads`, "leads.view"], ["enquiries", `/${locale}/admin/enquiries`, "leads.view"], ["opportunities", `/${locale}/admin/opportunities`, "opportunities.view"], ["quotations", `/${locale}/admin/sales?type=QUOTATION`, "quotations.manage"], ["orders", `/${locale}/admin/sales?type=SALES_ORDER`, "orders.manage"], ["invoices", `/${locale}/admin/sales?type=INVOICE`, "invoices.view"], ["payments", `/${locale}/admin/payments`, "payments.manage"], ["deliveries", `/${locale}/admin/deliveries`, "deliveries.manage"]] },
    { title: frTitle(locale, "products"), items: [["products", `/${locale}/admin/products`, "products.view"], ["inventory", `/${locale}/admin/inventory`, "warehouses.view"], ["suppliers", `/${locale}/admin/suppliers`, "suppliers.view"]] },
    { title: frTitle(locale, "finance"), items: [["reports", `/${locale}/admin/receivables`, "reports.view"], ["expenses", `/${locale}/admin/expenses`, "expenses.manage"], ["tax", `/${locale}/admin/tax`, "settings.manage"]] },
    { title: frTitle(locale, "system"), items: [["website", `/${locale}/admin/website`, "website.manage"], ["systemHealth", `/${locale}/admin/system-health`, "system.health.view"], ["users", `/${locale}/admin/users`, "users.view"], ["audit", `/${locale}/admin/audit`, "audit.view"], ["settings", `/${locale}/admin/settings`, "settings.view"]] },
  ] as const;
  return <><header className="header admin-header"><div className="container admin-header-inner"><BrandLockup href={`/${locale}/admin`} /><AdminSearch locale={locale} /><nav className="admin-user-nav" aria-label={locale === "fr" ? "Compte" : "Account"}><span className="user-avatar" aria-hidden="true">{session.user.name?.slice(0, 1).toUpperCase() ?? "O"}</span><span className="user-name">{session.user.name}</span><span className="language-switch"><Link href="/en/admin">EN</Link><Link href="/fr/admin">FR</Link></span><SignOutButton href={`/${locale}`} className="sign-out-button">{locale === "fr" ? "Déconnexion" : "Sign out"}</SignOutButton></nav></div></header><div className="shell"><aside className="sidebar"><div className="sidebar-label">{locale === "fr" ? "ESPACE DE TRAVAIL" : "WORKSPACE"}</div><nav aria-label={locale === "fr" ? "Navigation d’administration" : "Administration navigation"}>{groups.map((group) => { const items = group.items.filter(([, , permission]) => permissions.has(permission)); return items.length ? <section className="sidebar-group" key={group.title}><h2>{group.title}</h2>{items.map(([key, href]) => <Link className="sidebar-link" key={key} href={href}>{t(key)}</Link>)}</section> : null; })}</nav><div className="sidebar-foot"><span className="status-dot" /> {locale === "fr" ? "Espace ODEM sécurisé" : "Secure ODEM workspace"}</div></aside><main className="content">{children}</main></div></>;
}

function frTitle(locale: string, group: string) {
  const french: Record<string, string> = { overview: "APERÇU", commercial: "COMMERCIAL", products: "PRODUITS ET STOCKS", finance: "FINANCE", system: "SITE ET SYSTÈME" };
  const english: Record<string, string> = { overview: "OVERVIEW", commercial: "COMMERCIAL", products: "PRODUCTS AND SUPPLY", finance: "FINANCE", system: "WEBSITE AND SYSTEM" };
  return (locale === "fr" ? french : english)[group];
}
