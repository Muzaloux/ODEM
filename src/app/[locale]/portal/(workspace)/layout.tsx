import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { BrandLockup } from "@/components/brand-lockup";
import { SignOutButton } from "@/components/sign-out-button";

export default async function CustomerPortalLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user) redirect(`/${locale}/login`);
  if (session.user.accountType !== "customer") redirect(`/${locale}/admin`);
  const account = await prisma.customerPortalAccount.findUnique({ where: { id: session.user.portalAccountId }, select: { status: true, customerId: true, customer: { select: { status: true, registeredName: true, tradingName: true } } } });
  if (!account || account.status === "ARCHIVED") redirect(`/${locale}/login`);
  if (account.status !== "APPROVED" || !account.customerId || account.customer?.status !== "ACTIVE") redirect(`/${locale}/portal/status`);
  const fr = locale === "fr";
  const company = account.customer?.tradingName || account.customer?.registeredName || session.user.name || (fr ? "Votre entreprise" : "Your business");
  const nav = [
    [fr ? "Vue d’ensemble" : "Overview", `/${locale}/portal`],
    [fr ? "Catalogue" : "Catalogue", `/${locale}/portal/products`],
    [fr ? "Devis" : "Quotations", `/${locale}/portal/quotations`],
    [fr ? "Commandes" : "Orders", `/${locale}/portal/orders`],
    [fr ? "Livraisons" : "Deliveries", `/${locale}/portal/deliveries`],
    [fr ? "Factures" : "Invoices", `/${locale}/portal/invoices`],
    [fr ? "Paiements" : "Payments", `/${locale}/portal/payments`],
    [fr ? "Relevés" : "Statements", `/${locale}/portal/statements`],
    [fr ? "Favoris" : "Favourites", `/${locale}/portal/favourites`],
    [fr ? "Notifications" : "Notifications", `/${locale}/portal/notifications`],
    [fr ? "Assistance" : "Support", `/${locale}/portal/support`],
  ];
  return <div className="customer-portal"><div className="portal-utility-bar"><div className="container"><span>{fr ? "Approvisionnement professionnel" : "Professional wholesale supply"}</span><span className="language-switch"><Link href="/en/portal">EN</Link><Link href="/fr/portal">FR</Link></span></div></div>
    <header className="portal-header"><div className="container portal-header-main"><BrandLockup href={`/${locale}/portal`} subtitle={fr ? "Espace client" : "Customer portal"}/><form className="portal-search" action={`/${locale}/portal/products`}><label className="visually-hidden" htmlFor="portal-search">{fr ? "Rechercher des produits" : "Search products"}</label><span aria-hidden="true">⌕</span><input id="portal-search" type="search" name="q" placeholder={fr ? "Rechercher des produits, marques et catégories…" : "Search products, brands and categories…"}/><button type="submit">{fr ? "Rechercher" : "Search"}</button></form><div className="portal-header-actions"><Link aria-label={fr ? "Favoris" : "Favourites"} href={`/${locale}/portal/favourites`}>♡</Link><Link aria-label={fr ? "Notifications" : "Notifications"} href={`/${locale}/portal/notifications`}>♧</Link><Link aria-label={fr ? "Panier de devis" : "Quotation basket"} href={`/${locale}/portal/quotation-basket`}>▱</Link><details className="portal-account-menu"><summary aria-label={fr ? "Menu du compte" : "Account menu"}><span className="portal-account-avatar">{company.slice(0, 1).toUpperCase()}</span></summary><div><strong>{company}</strong><Link href={`/${locale}/portal/company`}>{fr ? "Profil de l’entreprise" : "Company profile"}</Link><Link href={`/${locale}/portal/settings`}>{fr ? "Paramètres" : "Settings"}</Link><SignOutButton href={`/${locale}`} className="portal-signout">{fr ? "Déconnexion" : "Sign out"}</SignOutButton></div></details></div></div><nav className="portal-main-nav container" aria-label={fr ? "Navigation client" : "Customer navigation"}>{nav.map(([label, href]) => <Link href={href} key={href}>{label}</Link>)}</nav></header>
    <main className="portal-main">{children}</main>
    <footer className="portal-footer"><div className="container"><span>ODEM · {fr ? "Espace client professionnel" : "Business customer portal"}</span><Link href={`/${locale}/contact`}>{fr ? "Contacter l’équipe commerciale" : "Contact the commercial team"}</Link></div></footer>
  </div>;
}
