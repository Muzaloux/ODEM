import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { CommercialDocuments } from "@/components/commercial-documents";
const access: Record<string, string> = { QUOTATION: "quotations.manage", PROFORMA: "invoices.view", INVOICE: "invoices.view", SALES_ORDER: "orders.manage" };
export default async function SalesDocumentsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ type?: string }> }) {
  const [{ locale }, query, session] = await Promise.all([params, searchParams, auth()]); if (!session?.user) redirect(`/${locale}/login`);
  const type = query.type && access[query.type] ? query.type : "QUOTATION"; if (!(await hasPermission(session.user.id, access[type]!))) redirect(`/${locale}/admin`);
  const [items, customers, variants] = await Promise.all([
    prisma.commercialDocument.findMany({ where: { type: type as never }, include: { customer: { select: { reference: true, registeredName: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.customer.findMany({ where: { status: { in: ["ACTIVE", "PROSPECT", "DRAFT"] } }, select: { id: true, reference: true, registeredName: true, preferredCurrency: true }, orderBy: { registeredName: "asc" } }),
    prisma.productVariant.findMany({ where: { active: true, product: { status: "ACTIVE" } }, select: { id: true, nameEn: true, sku: true, product: { select: { nameEn: true } } }, orderBy: [{ product: { nameEn: "asc" } }, { nameEn: "asc" }] }),
  ]);
  const fr = locale === "fr"; const title = type === "QUOTATION" ? (fr ? "Devis" : "Quotations") : type === "INVOICE" ? (fr ? "Factures" : "Invoices") : type === "SALES_ORDER" ? (fr ? "Commandes clients" : "Sales orders") : (fr ? "Factures pro forma" : "Pro forma invoices");
  return <><p className="muted">{fr ? "Commercial / Ventes" : "Commercial / Sales"}</p><h1>{title}</h1><p className="muted">{fr ? "Documents enregistrés et transitions auditées." : "Recorded documents and audited status transitions."}</p><nav className="document-tabs">{[["QUOTATION",fr?"Devis":"Quotations"],["SALES_ORDER",fr?"Commandes":"Sales orders"],["PROFORMA",fr?"Pro forma":"Pro forma"],["INVOICE",fr?"Factures":"Invoices"]].map(([key,label])=><a className={type===key?"selected":""} href={`/${locale}/admin/sales?type=${key}`} key={key}>{label}</a>)}</nav><CommercialDocuments initial={items.map((x)=>({ id:x.id,reference:x.reference,type:x.type,status:x.status,currency:x.currency,total:x.total.toString(),customer:x.customer,createdAt:x.createdAt.toISOString(),validUntil:x.validUntil?.toISOString()??null }))} customers={customers} variants={variants.map((x)=>({id:x.id,product:x.product.nameEn,variant:x.nameEn ?? "",sku:x.sku}))} defaultType={type} locale={locale}/></>;
}
