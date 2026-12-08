import Link from "next/link";
import { redirect } from "next/navigation";
import type { CommercialDocumentStatus, CommercialDocumentType, Prisma } from "@/generated/prisma/client";
import { auth } from "@/auth";
import { documentTitles } from "@/features/documents/commercial";
import { documentTemplateOptions } from "@/features/documents/templates";
import { getPermissions } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

const issuedTypes: { type: CommercialDocumentType; permission: string; statuses: CommercialDocumentStatus[] }[] = [
  { type: "INVOICE", permission: "invoices.view", statuses: ["ISSUED"] },
  { type: "PROFORMA", permission: "invoices.view", statuses: ["ISSUED"] },
  { type: "CREDIT_NOTE", permission: "invoices.view", statuses: ["ISSUED"] },
  { type: "QUOTATION", permission: "quotations.manage", statuses: ["ISSUED", "ACCEPTED"] },
  { type: "SALES_ORDER", permission: "orders.manage", statuses: ["ISSUED"] },
  { type: "DELIVERY_NOTE", permission: "deliveries.manage", statuses: ["DISPATCHED", "DELIVERED"] },
  { type: "PAYMENT_RECEIPT", permission: "payments.manage", statuses: ["CONFIRMED"] },
  { type: "CUSTOMER_STATEMENT", permission: "reports.view", statuses: ["ISSUED"] },
];

export default async function DocumentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ type?: string; q?: string; page?: string }>;
}) {
  const [{ locale }, query, session] = await Promise.all([params, searchParams, auth()]);
  if (!session?.user) redirect(`/${locale}/admin/login`);
  const permissions = await getPermissions(session.user.id);
  const visibleTypes = issuedTypes.filter(({ permission }) => permissions.has(permission));
  const templates = documentTemplateOptions.filter(({ permission }) => permissions.has(permission));
  if (!visibleTypes.length && !templates.length) redirect(`/${locale}/admin`);

  const selectedType = visibleTypes.find(({ type }) => type === query.type)?.type;
  const filter = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const page = Math.max(1, Math.min(10000, Number.parseInt(query.page ?? "1", 10) || 1));
  const conditions: Prisma.CommercialDocumentWhereInput[] = visibleTypes
    .filter(({ type }) => !selectedType || type === selectedType)
    .map(({ type, statuses }) => ({ type, status: { in: statuses } }));
  const where: Prisma.CommercialDocumentWhereInput = {
    OR: conditions,
    ...(filter ? { AND: [{ OR: [
      { reference: { contains: filter, mode: "insensitive" } },
      { customer: { registeredName: { contains: filter, mode: "insensitive" } } },
    ] }] } : {}),
  };
  const [items, total] = visibleTypes.length ? await Promise.all([
    prisma.commercialDocument.findMany({
      where,
      select: { id: true, reference: true, type: true, status: true, currency: true, total: true, issuedAt: true, createdAt: true, customer: { select: { registeredName: true } } },
      orderBy: [{ issuedAt: "desc" }, { createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * 25,
      take: 26,
    }),
    prisma.commercialDocument.count({ where }),
  ]) : [[], 0];

  const fr = locale === "fr";
  const label = (type: CommercialDocumentType) => documentTitles[type][fr ? 1 : 0];
  const money = (amount: Prisma.Decimal, currency: string) => new Intl.NumberFormat(fr ? "fr-CM" : "en-CM", { style: "currency", currency }).format(Number(amount));
  const makeHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (selectedType) params.set("type", selectedType);
    if (filter) params.set("q", filter);
    params.set("page", String(nextPage));
    return `/${locale}/admin/documents?${params}`;
  };

  return <>
    <div className="admin-page-intro"><div>
      <p className="muted">{fr ? "FINANCE · ARCHIVES" : "FINANCE · RECORDS"}</p>
      <h1>{fr ? "Documents émis" : "Issued documents"}</h1>
      <p>{fr ? "Consultez et téléchargez les factures et les autres documents commerciaux." : "View and download invoices and other issued business documents."}</p>
    </div></div>

    <section className="panel document-template-panel">
      <div className="admin-panel-heading"><div>
        <p className="eyebrow">{fr ? "MODÈLES PDF" : "PDF TEMPLATES"}</p>
        <h2>{fr ? "Télécharger un modèle" : "Download a template"}</h2>
        <p className="muted">{fr ? "Spécimens ODEM avec la présentation actuelle. Ils sont marqués comme exemples." : "ODEM specimens using the current branding. Each is marked as a sample."}</p>
      </div></div>
      <div className="document-template-grid">{templates.map((item) => <a className="document-template-card" href={`/${locale}/api/admin/document-templates/${item.key}?lang=${locale}`} key={item.key}>
        <span aria-hidden="true">PDF</span><strong>{fr ? item.labelFr : item.labelEn}</strong><small>{fr ? "Télécharger le modèle" : "Download sample template"}</small>
      </a>)}</div>
    </section>

    {!!visibleTypes.length && <section className="panel document-register-panel">
      <div className="admin-panel-heading"><div>
        <p className="eyebrow">{fr ? "REGISTRE" : "REGISTER"}</p>
        <h2>{fr ? "Documents commerciaux" : "Commercial documents"}</h2>
        <p className="muted">{total} {fr ? "document(s) émis" : "issued document(s)"}</p>
      </div></div>
      <form className="employee-filter" method="get">
        <label>{fr ? "Type de document" : "Document type"}<select name="type" defaultValue={selectedType ?? "ALL"}>
          <option value="ALL">{fr ? "Tous les types" : "All types"}</option>
          {visibleTypes.map(({ type }) => <option key={type} value={type}>{label(type)}</option>)}
        </select></label>
        <label>{fr ? "Référence ou client" : "Reference or customer"}<input name="q" defaultValue={filter} maxLength={80} /></label>
        <button className="button" type="submit">{fr ? "Filtrer" : "Filter"}</button>
      </form>
      <div className="table-wrap"><table>
        <thead><tr><th>{fr ? "Référence" : "Reference"}</th><th>{fr ? "Type" : "Type"}</th><th>{fr ? "Client" : "Customer"}</th><th>{fr ? "Date d’émission" : "Issue date"}</th><th>{fr ? "Statut" : "Status"}</th><th>{fr ? "Total" : "Total"}</th><th>{fr ? "Fichier" : "File"}</th></tr></thead>
        <tbody>{items.slice(0, 25).map((item) => {
          const pdf = `/${locale}/api/admin/commercial-documents/${item.id}/pdf?lang=${locale}`;
          return <tr key={item.id}>
            <td><strong>{item.reference}</strong></td><td>{label(item.type)}</td><td>{item.customer?.registeredName ?? "—"}</td>
            <td>{(item.issuedAt ?? item.createdAt).toLocaleDateString(fr ? "fr-CM" : "en-GB", { timeZone: "Africa/Douala" })}</td>
            <td>{item.status}</td><td>{money(item.total, item.currency)}</td>
            <td className="document-file-actions"><a href={pdf} target="_blank" rel="noreferrer">{fr ? "Ouvrir" : "Open"}</a><a href={`${pdf}&download=1`}>{fr ? "Télécharger" : "Download"}</a></td>
          </tr>;
        })}</tbody>
      </table>
      {!items.length && <p className="muted">{fr ? "Aucun document ne correspond à ces filtres." : "No documents match these filters."}</p>}</div>
      <nav className="employee-actions" aria-label={fr ? "Pagination des documents" : "Document pagination"}>
        {page > 1 && <Link href={makeHref(page - 1)} className="button">{fr ? "Précédent" : "Previous"}</Link>}
        {total > page * 25 && <Link href={makeHref(page + 1)} className="button">{fr ? "Suivant" : "Next"}</Link>}
      </nav>
    </section>}
  </>;
}
