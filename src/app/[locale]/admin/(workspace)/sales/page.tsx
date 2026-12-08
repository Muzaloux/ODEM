import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getPermissions } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { pickerVariants } from "@/features/catalogue/variant-picker";
import { CommercialDocuments } from "@/components/commercial-documents";

const types = ["QUOTATION", "SALES_ORDER", "PROFORMA", "INVOICE"] as const;
const access = { QUOTATION: "quotations.manage", PROFORMA: "invoices.view", INVOICE: "invoices.view", SALES_ORDER: "orders.manage" };

export default async function SalesDocumentsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ type?: string; variant?: string; q?: string; page?: string }> }) {
  const [{ locale }, query, session] = await Promise.all([params, searchParams, auth()]);
  if (!session?.user) redirect(`/${locale}/admin/login`);
  const permissions = await getPermissions(session.user.id);
  const type = types.find((value) => value === query.type) ?? "QUOTATION";
  if (!permissions.has(access[type])) redirect(`/${locale}/admin`);
  const invoices = type === "INVOICE" || type === "PROFORMA";
  const canCreate = permissions.has(invoices ? "invoices.create" : access[type]);
  const page = Math.max(1, Math.min(10000, Number.parseInt(query.page ?? "1", 10) || 1));
  const filter = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const variantId = typeof query.variant === "string" ? query.variant : undefined;
  const [items, customers, variants, picked] = await Promise.all([
    prisma.commercialDocument.findMany({
      where: { type, ...(filter ? { reference: { contains: filter, mode: "insensitive" } } : {}) },
      select: { id: true, reference: true, type: true, status: true, currency: true, total: true, createdAt: true, customer: { select: { registeredName: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * 25, take: 26,
    }),
    canCreate ? prisma.customer.findMany({ where: { status: { in: ["ACTIVE", "PROSPECT", "DRAFT"] } }, select: { id: true, reference: true, registeredName: true, preferredCurrency: true }, orderBy: { registeredName: "asc" } }) : [],
    canCreate ? pickerVariants(locale) : [],
    canCreate && variantId ? pickerVariants(locale, "", variantId) : [],
  ]);
  const fr = locale === "fr";
  const titles = fr ? { QUOTATION: "Devis", SALES_ORDER: "Commandes", PROFORMA: "Pro forma", INVOICE: "Factures" } : { QUOTATION: "Quotations", SALES_ORDER: "Sales orders", PROFORMA: "Pro forma", INVOICE: "Invoices" };
  const link = (number: number) => `?${new URLSearchParams({ type, q: filter, page: String(number) })}`;
  return <>
    <h1>{titles[type]}</h1>
    <nav className="document-tabs" aria-label={fr ? "Types de document" : "Document types"}>{types.filter((key) => permissions.has(access[key])).map((key) =>
      <Link className={type === key ? "selected" : ""} aria-current={type === key ? "page" : undefined} href={`/${locale}/admin/sales?type=${key}`} key={key}>{titles[key]}</Link>)}</nav>
    <CommercialDocuments key={type} initial={items.slice(0, 25).map((item) => ({ ...item, total: item.total.toString(), createdAt: item.createdAt.toISOString() }))}
      customers={customers} variants={[...picked, ...variants.filter((variant) => variant.id !== picked[0]?.id)]} defaultType={type} locale={locale} canCreate={canCreate} canIssue={permissions.has(invoices ? "invoices.approve" : access[type])}
      canInvoiceOrder={permissions.has("invoices.create")} initialVariantId={variantId} />
    <nav className="employee-actions" aria-label={fr ? "Pagination des documents" : "Document pagination"}>
      {page > 1 && <Link href={link(page - 1)} className="button">{fr ? "Précédent" : "Previous"}</Link>}
      {items.length > 25 && <Link href={link(page + 1)} className="button">{fr ? "Suivant" : "Next"}</Link>}
    </nav>
  </>;
}
