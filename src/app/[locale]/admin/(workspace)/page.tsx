import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, BarChart3, Bell, ChevronRight, ClipboardList, CreditCard, FilePlus2, Globe, Package, PackageCheck, Plus, ShoppingBag, Tags, UserRoundCheck, UserPlus, WalletCards, Warehouse } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getPermissions } from "@/lib/permissions";

type MonthValue = { period: string; total: string };

export default async function Dashboard({ params }: { params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user) redirect(`/${locale}/admin/login`);
  if (session.user.mustChangePassword) redirect(`/${locale}/change-password`);
  const fr = locale === "fr"; const permissions = await getPermissions(session.user.id);
  const isGeneralManager = session.user.roles.includes("General Manager");
  if (!permissions.has("dashboard.view")) return <><h1>{fr ? "Accès refusé" : "Access denied"}</h1><p className="muted">{fr ? "Votre compte ne dispose pas de l’accès au tableau de bord." : "Your account does not have dashboard access."}</p></>;
  const now = new Date();
  // Cameroon observes UTC+1 year-round; derive monthly reporting boundaries in Africa/Douala.
  const doualaNow = new Date(now.getTime() + 60 * 60_000);
  const currentMonth = new Date(Date.UTC(doualaNow.getUTCFullYear(), doualaNow.getUTCMonth(), 1) - 60 * 60_000);
  const nextMonth = new Date(Date.UTC(doualaNow.getUTCFullYear(), doualaNow.getUTCMonth() + 1, 1) - 60 * 60_000);
  const chartStart = new Date(Date.UTC(doualaNow.getUTCFullYear(), doualaNow.getUTCMonth() - 5, 1) - 60 * 60_000);
  const canSales = permissions.has("invoices.view");
  const canReceivables = permissions.has("finance.reports.view") || permissions.has("reports.view");
  const canPayments = permissions.has("payments.manage") || permissions.has("finance.transactions.view");
  const canOrders = permissions.has("orders.manage");
  const canApprovals = permissions.has("customers.portal.approvals.view");
  const canEnquiries = permissions.has("leads.view");
  const canInventory = permissions.has("warehouses.view");
  const canProducts = permissions.has("products.view");
  const canPricing = permissions.has("pricing.view");
  const canWebsite = permissions.has("website.manage");
  const canDeliveries = permissions.has("deliveries.manage");

  const [sales, receivables, payments, orders, approvals, enquiries, lowStock, deliveries, chartRows, activeProducts, websiteDrafts, productsMissingPrices] = await Promise.all([
    canSales ? prisma.commercialDocument.aggregate({ where: { type: "INVOICE", status: "ISSUED", currency: "XAF", issuedAt: { gte: currentMonth, lt: nextMonth } }, _sum: { total: true }, _count: { _all: true } }) : null,
    canReceivables ? prisma.$queryRaw<Array<{ amount: string | null }>>`SELECT COALESCE(SUM("direction" * "amount"), 0)::text AS amount FROM "CustomerAccountEntry" WHERE "currency" = 'XAF'` : [],
    canPayments ? prisma.customerPayment.aggregate({ where: { status: "CONFIRMED", currency: "XAF", receivedAt: { gte: currentMonth, lt: nextMonth } }, _sum: { amount: true } }) : null,
    canOrders ? prisma.commercialDocument.count({ where: { type: "SALES_ORDER", status: { in: ["ACCEPTED", "CONFIRMED", "DISPATCHED"] } } }) : 0,
    canApprovals ? prisma.customerPortalAccount.count({ where: { status: "PENDING_APPROVAL" } }) : 0,
    canEnquiries ? prisma.businessEnquiry.count({ where: { status: { in: ["NEW", "ASSIGNED", "IN_REVIEW"] } } }) : 0,
    canInventory ? prisma.$queryRaw<Array<{ count: number }>>`SELECT COUNT(*)::int AS count FROM "InventoryBalance" b JOIN "Warehouse" w ON w."id" = b."warehouseId" JOIN "ProductVariant" v ON v."id" = b."variantId" JOIN "Product" p ON p."id" = v."productId" WHERE w."active" = true AND v."active" = true AND p."status" = 'ACTIVE' AND v."minimumStock" > 0 AND (b."onHandQuantity" - b."reservedQuantity") <= v."minimumStock"` : [],
    canDeliveries ? prisma.commercialDocument.count({ where: { type: "DELIVERY_NOTE", status: { in: ["ISSUED", "DISPATCHED"] } } }) : 0,
    canSales ? prisma.$queryRaw<Array<{ period: string; total: string }>>`SELECT TO_CHAR(DATE_TRUNC('month', "issuedAt"), 'YYYY-MM') AS period, COALESCE(SUM("total"), 0)::text AS total FROM "CommercialDocument" WHERE "type" = 'INVOICE' AND "status" = 'ISSUED' AND "currency" = 'XAF' AND "issuedAt" >= ${chartStart} AND "issuedAt" < ${nextMonth} GROUP BY DATE_TRUNC('month', "issuedAt") ORDER BY DATE_TRUNC('month', "issuedAt")` : [],
    canProducts ? prisma.product.count({ where: { status: "ACTIVE" } }) : 0,
    canWebsite ? prisma.websiteContent.count({ where: { published: false } }) : 0,
    canPricing ? prisma.product.count({ where: {
      status: "ACTIVE",
      variants: { some: { active: true, prices: { none: {
        type: "WHOLESALE", effectiveFrom: { lte: now },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      } } } },
    } }) : 0,
  ]);

  const chartMap = new Map((chartRows as MonthValue[]).map((row) => [row.period, Number(row.total)]));
  const months = Array.from({ length: 6 }, (_, index) => { const date = new Date(Date.UTC(doualaNow.getUTCFullYear(), doualaNow.getUTCMonth() - 5 + index, 1)); const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`; return { key, label: new Intl.DateTimeFormat(fr ? "fr-CM" : "en-CM", { month: "short", timeZone: "Africa/Douala" }).format(date), amount: chartMap.get(key) ?? 0 }; });
  const maxChartValue = Math.max(1, ...months.map((month) => month.amount));
  const xaf = (amount: number | string) => new Intl.NumberFormat(fr ? "fr-CM" : "en-CM", { style: "currency", currency: "XAF", maximumFractionDigits: 0 }).format(Number(amount));
  const kpis = [
    ...(canSales ? [{ id: "sales", label: fr ? "Factures émises ce mois" : "Invoices issued this month", value: xaf(sales?._sum.total?.toString() ?? 0), icon: BarChart3, href: `/${locale}/admin/sales?type=INVOICE`, foot: fr ? `${sales?._count._all ?? 0} facture(s) · XAF` : `${sales?._count._all ?? 0} invoice(s) · XAF` }] : []),
    ...(canReceivables ? [{ id: "receivables", label: fr ? "Créances clients" : "Receivables", value: xaf(receivables[0]?.amount ?? 0), icon: WalletCards, href: `/${locale}/admin/receivables`, foot: fr ? "Solde du grand livre · XAF" : "Ledger balance · XAF" }] : []),
    ...(canOrders ? [{ id: "orders", label: fr ? "Commandes en cours" : "Orders in progress", value: String(orders), icon: ShoppingBag, href: `/${locale}/admin/sales?type=SALES_ORDER`, foot: fr ? "Commandes confirmées et expédiées" : "Confirmed and dispatched orders" }] : []),
    ...(canApprovals ? [{ id: "approvals", label: fr ? "Approbations client" : "Account approvals", value: String(approvals), icon: UserRoundCheck, href: `/${locale}/admin/customers/approvals`, foot: fr ? "Demandes à examiner" : "Applications awaiting review" }] : []),
    ...(canInventory ? [{ id: "inventory", label: fr ? "Produits à réapprovisionner" : "Products to restock", value: String(lowStock[0]?.count ?? 0), icon: PackageCheck, href: `/${locale}/admin/inventory`, foot: fr ? "Au niveau minimum ou en dessous" : "At or below their stock threshold" }] : []),
    ...(canProducts ? [{ id: "products", label: fr ? "Produits actifs" : "Active products", value: String(activeProducts), icon: Package, href: `/${locale}/admin/products`, foot: fr ? "Catalogue interne" : "Internal catalogue" }] : []),
    ...(canPricing ? [{ id: "prices", label: fr ? "Prix de gros manquants" : "Products without wholesale prices", value: String(productsMissingPrices), icon: Tags, href: `/${locale}/admin/pricing?status=missing`, foot: fr ? "Configuration tarifaire requise" : "Pricing setup required" }] : []),
    ...(canWebsite ? [{ id: "website", label: fr ? "Pages non publiées" : "Unpublished pages", value: String(websiteDrafts), icon: Globe, href: `/${locale}/admin/website`, foot: fr ? "Contenu du site à vérifier" : "Website content to review" }] : []),
  ];
  const actions = [
    ...(canApprovals && approvals > 0 ? [{ label: fr ? "Demandes de comptes clients" : "Customer account applications", count: approvals, href: `/${locale}/admin/customers/approvals`, icon: UserRoundCheck }] : []),
    ...(canEnquiries && enquiries > 0 ? [{ label: fr ? "Demandes de devis du site" : "Website quotation requests", count: enquiries, href: `/${locale}/admin/enquiries`, icon: ClipboardList }] : []),
    ...(canInventory && lowStock[0]?.count > 0 ? [{ label: fr ? "Produits sous le seuil de stock" : "Products below stock threshold", count: lowStock[0].count, href: `/${locale}/admin/inventory`, icon: PackageCheck }] : []),
    ...(canDeliveries && deliveries > 0 ? [{ label: fr ? "Livraisons à suivre" : "Deliveries to follow up", count: deliveries, href: `/${locale}/admin/deliveries`, icon: PackageCheck }] : []),
    ...(canWebsite && websiteDrafts > 0 ? [{ label: fr ? "Pages du site à publier" : "Website pages to publish", count: websiteDrafts, href: `/${locale}/admin/website`, icon: Globe }] : []),
  ];
  const shortcuts = [
    ...(canInventory ? [{ label: fr ? "Ouvrir l’inventaire" : "Open inventory", description: fr ? "Soldes et mouvements de stock" : "Stock balances and movements", href: `/${locale}/admin/inventory`, icon: PackageCheck }] : []),
    ...(canProducts ? [{ label: fr ? "Gérer les produits" : "Manage products", description: fr ? "Fiches, catégories et visibilité" : "Product details, categories and visibility", href: `/${locale}/admin/products`, icon: Package }] : []),
    ...(canWebsite ? [{ label: fr ? "Modifier le site" : "Edit website content", description: fr ? "Pages publiques en français et en anglais" : "Public pages in English and French", href: `/${locale}/admin/website`, icon: Globe }] : []),
    ...(canApprovals ? [{ label: fr ? "Demandes client" : "Customer applications", description: fr ? "Examiner les demandes en attente" : "Review pending applications", href: `/${locale}/admin/customers/approvals`, icon: UserRoundCheck }] : []),
    ...(permissions.has("notifications.view") ? [{ label: fr ? "Notifications" : "Notifications", description: fr ? "Voir les mises à jour de votre espace" : "Review workspace updates", href: `/${locale}/admin/notifications`, icon: Bell }] : []),
  ];

  const visibleKpis = isGeneralManager
    ? kpis.filter((item) => ["approvals", "inventory", "products", "prices"].includes(item.id)).slice(0, 4)
    : kpis;
  const quickActions = [
    ...(permissions.has("products.create") ? [{ label: fr ? "Ajouter un produit" : "Add product", href: `/${locale}/admin/products#add-product`, icon: Plus }] : []),
    ...(permissions.has("pricing.manage") && canPricing ? [{ label: fr ? "Gérer les tarifs" : "Manage prices", href: `/${locale}/admin/pricing`, icon: Tags }] : []),
    ...(permissions.has("inventory.receive") ? [{ label: fr ? "Réceptionner le stock" : "Receive stock", href: `/${locale}/admin/inventory#receive-stock`, icon: Warehouse }] : []),
    ...(permissions.has("invoices.create") ? [{ label: fr ? "Créer une facture" : "Create invoice", href: `/${locale}/admin/sales?type=INVOICE#create-document`, icon: FilePlus2 }] : []),
    ...(permissions.has("customers.create") ? [{ label: fr ? "Ajouter un client" : "Add customer", href: `/${locale}/admin/customers#new-customer`, icon: UserPlus }] : []),
    ...(permissions.has("quotations.manage") ? [{ label: fr ? "Créer un devis" : "Create quotation", href: `/${locale}/admin/sales?type=QUOTATION#create-document`, icon: FilePlus2 }] : []),
  ];

  return <>
    <div className="admin-page-intro"><div><p className="muted">{fr ? "ESPACE EMPLOYÉ · ODEM" : "ODEM · EMPLOYEE WORKSPACE"}</p><h1>{fr ? `Bonjour, ${session.user.name?.split(" ")[0] || "bienvenue"}` : `Welcome back, ${session.user.name?.split(" ")[0] || "there"}`}</h1><p>{fr ? "Voici les opérations et les tâches liées à vos accès." : "Here are the operations and tasks available to your role."}</p></div><span className="dashboard-date">{new Intl.DateTimeFormat(fr ? "fr-CM" : "en-CM", { dateStyle: "full", timeZone: "Africa/Douala" }).format(now)}</span></div>
    {visibleKpis.length ? <section className="admin-kpi-grid">{visibleKpis.map((item) => { const Icon = item.icon; return <Link className="admin-kpi-card" href={item.href} key={item.label}><Icon size={21} aria-hidden="true"/><span>{item.label}</span><strong>{item.value}</strong><small>{item.foot}</small></Link>; })}</section> : null}
    {quickActions.length > 0 && <section className="admin-quick-actions"><div className="admin-panel-heading"><div><p className="eyebrow">{fr ? "ACCÈS RAPIDE" : "QUICK ACTIONS"}</p><h2>{fr ? "Créer et gérer" : "Create and manage"}</h2></div></div><div>{quickActions.map((action) => { const Icon = action.icon; return <Link href={action.href} key={action.label}><Icon size={17} aria-hidden="true"/>{action.label}<ArrowUpRight size={14} aria-hidden="true"/></Link>; })}</div></section>}
    <div className={isGeneralManager ? "admin-dashboard-columns admin-dashboard-columns-compact" : "admin-dashboard-columns"}>
      {!isGeneralManager && canSales ? <section className="panel admin-sales-chart"><div className="admin-panel-heading"><div><p className="eyebrow">{fr ? "ACTIVITÉ COMMERCIALE" : "COMMERCIAL ACTIVITY"}</p><h2>{fr ? "Factures émises" : "Invoices issued"}</h2><p className="muted">{fr ? "Évolution mensuelle · XAF" : "Monthly trend · XAF"}</p></div><Link href={`/${locale}/admin/sales?type=INVOICE`}>{fr ? "Voir les factures →" : "View invoices →"}</Link></div><div className="admin-chart" role="img" aria-label={fr ? "Total mensuel des factures émises en XAF pour les six derniers mois" : "Monthly issued invoice totals in XAF over the last six months"}><div className="admin-chart-gridlines" aria-hidden="true"><span/><span/><span/><span/></div><div className="admin-chart-bars">{months.map((month) => <div className="admin-chart-column" key={month.key} title={`${month.label}: ${xaf(month.amount)}`}><span className={month.key === months.at(-1)?.key ? "admin-chart-bar current" : "admin-chart-bar"} style={{ height: `${Math.max(4, month.amount / maxChartValue * 100)}%` }}/><strong>{month.label}</strong></div>)}</div></div><div className="admin-chart-caption"><span>{fr ? "Total du mois en cours" : "Current month total"}</span><strong>{xaf(sales?._sum.total?.toString() ?? 0)}</strong></div></section> : !isGeneralManager && <section className="panel admin-welcome-card"><div className="admin-welcome-icon"><PackageCheck size={20} aria-hidden="true"/></div><p className="eyebrow">ODEM · {fr ? "VOTRE ESPACE DE TRAVAIL" : "YOUR WORKSPACE"}</p><h2>{fr ? "Vos modules de travail" : "Your work modules"}</h2><p className="muted">{fr ? "Les outils ci-dessous correspondent aux accès configurés pour votre rôle." : "The tools below reflect the access configured for your role."}</p><Link href={shortcuts[0]?.href ?? `/${locale}/admin`}>{fr ? "Ouvrir votre espace" : "Open your workspace"}<ArrowUpRight size={15} aria-hidden="true"/></Link></section>}
      <section className="panel admin-actions-panel"><div className="admin-panel-heading"><div><p className="eyebrow">{fr ? "À TRAITER" : "NEEDS ATTENTION"}</p><h2>{fr ? "Actions en attente" : "Pending actions"}</h2></div></div>{actions.length ? <div className="admin-pending-list">{actions.map((action) => { const Icon = action.icon; return <Link className="admin-pending-row" href={action.href} key={action.href}><Icon size={18} aria-hidden="true"/><span>{action.label}</span><strong>{action.count}</strong><ChevronRight size={17} aria-hidden="true"/></Link>; })}</div> : <div className="admin-no-actions"><span>✓</span><p>{fr ? "Aucune action urgente ne nécessite votre attention." : "There are no urgent actions requiring your attention."}</p></div>}</section>
    </div>
    {!isGeneralManager && canPayments ? <section className="admin-payment-strip"><CreditCard size={18} aria-hidden="true"/><span>{fr ? "Paiements confirmés ce mois" : "Confirmed payments this month"}</span><strong>{xaf(payments?._sum.amount?.toString() ?? 0)}</strong><small>XAF</small><Link href={`/${locale}/admin/payments`}>{fr ? "Voir les paiements →" : "View payments →"}</Link></section> : null}
  </>;
}
