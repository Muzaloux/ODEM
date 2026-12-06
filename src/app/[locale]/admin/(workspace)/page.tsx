import Link from "next/link";
import { redirect } from "next/navigation";
import { BarChart3, ChevronRight, ClipboardList, CreditCard, PackageCheck, ShoppingBag, UserRoundCheck, WalletCards } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getPermissions } from "@/lib/permissions";

type MonthValue = { month: string; total: number };

export default async function Dashboard({ params }: { params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user) redirect(`/${locale}/admin/login`);
  if (session.user.mustChangePassword) redirect(`/${locale}/change-password`);
  const fr = locale === "fr"; const permissions = await getPermissions(session.user.id);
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
  const canInventory = permissions.has("inventory.view");
  const canDeliveries = permissions.has("deliveries.manage");

  const [sales, receivables, payments, orders, approvals, enquiries, lowStock, deliveries, chartRows] = await Promise.all([
    canSales ? prisma.commercialDocument.aggregate({ where: { type: "INVOICE", status: "ISSUED", currency: "XAF", issuedAt: { gte: currentMonth, lt: nextMonth } }, _sum: { total: true }, _count: { _all: true } }) : null,
    canReceivables ? prisma.$queryRaw<Array<{ amount: string | null }>>`SELECT COALESCE(SUM("direction" * "amount"), 0)::text AS amount FROM "CustomerAccountEntry" WHERE "currency" = 'XAF'` : [],
    canPayments ? prisma.customerPayment.aggregate({ where: { status: "CONFIRMED", currency: "XAF", receivedAt: { gte: currentMonth, lt: nextMonth } }, _sum: { amount: true } }) : null,
    canOrders ? prisma.commercialDocument.count({ where: { type: "SALES_ORDER", status: { in: ["ACCEPTED", "CONFIRMED", "DISPATCHED"] } } }) : 0,
    canApprovals ? prisma.customerPortalAccount.count({ where: { status: "PENDING_APPROVAL" } }) : 0,
    canEnquiries ? prisma.businessEnquiry.count({ where: { status: { in: ["NEW", "ASSIGNED", "IN_REVIEW"] } } }) : 0,
    canInventory ? prisma.$queryRaw<Array<{ count: number }>>`SELECT COUNT(*)::int AS count FROM "InventoryBalance" b JOIN "Warehouse" w ON w."id" = b."warehouseId" JOIN "ProductVariant" v ON v."id" = b."variantId" JOIN "Product" p ON p."id" = v."productId" WHERE w."active" = true AND v."active" = true AND p."status" = 'ACTIVE' AND v."minimumStock" > 0 AND (b."onHandQuantity" - b."reservedQuantity") <= v."minimumStock"` : [],
    canDeliveries ? prisma.commercialDocument.count({ where: { type: "DELIVERY_NOTE", status: { in: ["ISSUED", "DISPATCHED"] } } }) : 0,
    canSales ? prisma.$queryRaw<Array<{ period: string; total: string }>>`SELECT TO_CHAR(DATE_TRUNC('month', "issuedAt"), 'YYYY-MM') AS period, COALESCE(SUM("total"), 0)::text AS total FROM "CommercialDocument" WHERE "type" = 'INVOICE' AND "status" = 'ISSUED' AND "currency" = 'XAF' AND "issuedAt" >= ${chartStart} AND "issuedAt" < ${nextMonth} GROUP BY DATE_TRUNC('month', "issuedAt") ORDER BY DATE_TRUNC('month', "issuedAt")` : [],
  ]);

  const chartMap = new Map((chartRows as MonthValue[]).map((row) => [row.month, row.total]));
  const months = Array.from({ length: 6 }, (_, index) => { const date = new Date(Date.UTC(doualaNow.getUTCFullYear(), doualaNow.getUTCMonth() - 5 + index, 1)); const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`; return { key, label: new Intl.DateTimeFormat(fr ? "fr-CM" : "en-CM", { month: "short", timeZone: "Africa/Douala" }).format(date), amount: chartMap.get(key) ?? 0 }; });
  const maxChartValue = Math.max(1, ...months.map((month) => month.amount));
  const xaf = (amount: number | string) => new Intl.NumberFormat(fr ? "fr-CM" : "en-CM", { style: "currency", currency: "XAF", maximumFractionDigits: 0 }).format(Number(amount));
  const kpis = [
    ...(canSales ? [{ label: fr ? "Factures émises ce mois" : "Invoices issued this month", value: xaf(sales?._sum.total?.toString() ?? 0), icon: BarChart3, href: `/${locale}/admin/sales?type=INVOICE`, foot: fr ? `${sales?._count._all ?? 0} facture(s) · XAF` : `${sales?._count._all ?? 0} invoice(s) · XAF` }] : []),
    ...(canReceivables ? [{ label: fr ? "Créances clients" : "Receivables", value: xaf(receivables[0]?.amount ?? 0), icon: WalletCards, href: `/${locale}/admin/receivables`, foot: fr ? "Solde du grand livre · XAF" : "Ledger balance · XAF" }] : []),
    ...(canOrders ? [{ label: fr ? "Commandes en cours" : "Orders in progress", value: String(orders), icon: ShoppingBag, href: `/${locale}/admin/sales?type=SALES_ORDER`, foot: fr ? "Commandes confirmées et expédiées" : "Confirmed and dispatched orders" }] : []),
    ...(canApprovals ? [{ label: fr ? "Approbations client" : "Account approvals", value: String(approvals), icon: UserRoundCheck, href: `/${locale}/admin/customers/approvals`, foot: fr ? "Demandes à examiner" : "Applications awaiting review" }] : []),
  ];
  const actions = [
    ...(canApprovals && approvals > 0 ? [{ label: fr ? "Demandes de comptes clients" : "Customer account applications", count: approvals, href: `/${locale}/admin/customers/approvals`, icon: UserRoundCheck }] : []),
    ...(canEnquiries && enquiries > 0 ? [{ label: fr ? "Demandes de devis du site" : "Website quotation requests", count: enquiries, href: `/${locale}/admin/enquiries`, icon: ClipboardList }] : []),
    ...(canInventory && lowStock[0]?.count > 0 ? [{ label: fr ? "Produits sous le seuil de stock" : "Products below stock threshold", count: lowStock[0].count, href: `/${locale}/admin/inventory`, icon: PackageCheck }] : []),
    ...(canDeliveries && deliveries > 0 ? [{ label: fr ? "Livraisons à suivre" : "Deliveries to follow up", count: deliveries, href: `/${locale}/admin/deliveries`, icon: PackageCheck }] : []),
  ];

  return <>
    <div className="admin-page-intro"><div><p className="muted">{fr ? "Administration / Vue d’ensemble" : "Administration / Overview"}</p><h1>{fr ? "Vue d’ensemble de l’activité" : "Business overview"}</h1><p>{fr ? "Performance commerciale et opérations" : "Commercial performance and operations"}</p></div><span className="dashboard-date">{new Intl.DateTimeFormat(fr ? "fr-CM" : "en-CM", { dateStyle: "full", timeZone: "Africa/Douala" }).format(now)}</span></div>
    {kpis.length ? <section className="admin-kpi-grid">{kpis.map((item) => { const Icon = item.icon; return <Link className="admin-kpi-card" href={item.href} key={item.label}><Icon size={21} aria-hidden="true"/><span>{item.label}</span><strong>{item.value}</strong><small>{item.foot}</small></Link>; })}</section> : null}
    <div className="admin-dashboard-columns">
      {canSales ? <section className="panel admin-sales-chart"><div className="admin-panel-heading"><div><p className="eyebrow">{fr ? "ACTIVITÉ COMMERCIALE" : "COMMERCIAL ACTIVITY"}</p><h2>{fr ? "Factures émises" : "Invoices issued"}</h2><p className="muted">{fr ? "Évolution mensuelle · XAF" : "Monthly trend · XAF"}</p></div><Link href={`/${locale}/admin/sales?type=INVOICE`}>{fr ? "Voir les factures →" : "View invoices →"}</Link></div><div className="admin-chart" role="img" aria-label={fr ? "Total mensuel des factures émises en XAF pour les six derniers mois" : "Monthly issued invoice totals in XAF over the last six months"}><div className="admin-chart-gridlines" aria-hidden="true"><span/><span/><span/><span/></div><div className="admin-chart-bars">{months.map((month) => <div className="admin-chart-column" key={month.key} title={`${month.label}: ${xaf(month.amount)}`}><span className={month.key === months.at(-1)?.key ? "admin-chart-bar current" : "admin-chart-bar"} style={{ height: `${Math.max(4, month.amount / maxChartValue * 100)}%` }}/><strong>{month.label}</strong></div>)}</div></div><div className="admin-chart-caption"><span>{fr ? "Total du mois en cours" : "Current month total"}</span><strong>{xaf(sales?._sum.total?.toString() ?? 0)}</strong></div></section> : <section className="panel admin-sales-chart"><p className="eyebrow">ODEM · {fr ? "ESPACE DE TRAVAIL" : "WORKSPACE"}</p><h2>{fr ? "Bienvenue dans votre espace de travail" : "Welcome to your workspace"}</h2><p className="muted">{fr ? "Les informations affichées ici dépendent des modules associés à votre rôle." : "Information shown here is limited to the modules available to your role."}</p><Link href={`/${locale}/admin/customers`}>{fr ? "Ouvrir les clients →" : "Open customers →"}</Link></section>}
      <section className="panel admin-actions-panel"><div className="admin-panel-heading"><div><p className="eyebrow">{fr ? "À TRAITER" : "NEEDS ATTENTION"}</p><h2>{fr ? "Actions en attente" : "Pending actions"}</h2></div></div>{actions.length ? <div className="admin-pending-list">{actions.map((action) => { const Icon = action.icon; return <Link className="admin-pending-row" href={action.href} key={action.href}><Icon size={18} aria-hidden="true"/><span>{action.label}</span><strong>{action.count}</strong><ChevronRight size={17} aria-hidden="true"/></Link>; })}</div> : <div className="admin-no-actions"><span>✓</span><p>{fr ? "Aucune action urgente ne nécessite votre attention." : "There are no urgent actions requiring your attention."}</p></div>}</section>
    </div>
    {canPayments ? <section className="admin-payment-strip"><CreditCard size={18} aria-hidden="true"/><span>{fr ? "Paiements confirmés ce mois" : "Confirmed payments this month"}</span><strong>{xaf(payments?._sum.amount?.toString() ?? 0)}</strong><small>XAF</small><Link href={`/${locale}/admin/payments`}>{fr ? "Voir les paiements →" : "View payments →"}</Link></section> : null}
  </>;
}
