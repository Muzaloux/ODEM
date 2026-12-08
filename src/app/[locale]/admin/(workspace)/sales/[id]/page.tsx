import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { InvoiceShareButton } from "@/components/invoice-share-button";
import { commercialModel, documentTitles, officialDocument } from "@/features/documents/commercial";
import { auth } from "@/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { commercialReadPermission } from "@/features/sales/document-display";

export default async function SalesDetail({ params }: { params: Promise<{ id: string; locale: string }> }) {
  const [{ locale, id }, session] = await Promise.all([params, auth()]);
  if (!session?.user) redirect(`/${locale}/admin/login`);
  const doc = await prisma.commercialDocument.findUnique({ where: { id } });
  const permission = doc && commercialReadPermission[doc.type];
  if (!doc || !permission || !(await hasPermission(session.user.id, permission))) notFound();
  const fr = locale === "fr";
  const draft = doc.status === "DRAFT";
  const { model } = commercialModel(doc, fr ? "fr" : "en");
  const canRecordPayment = doc.type === "INVOICE" && doc.status === "ISSUED" && await hasPermission(session.user.id, "payments.manage");
  const pdf = `/api/admin/commercial-documents/${doc.id}/pdf?lang=${locale}`;
  const back = doc.type === "PAYMENT_RECEIPT" ? "/payments" : doc.type === "DELIVERY_NOTE" ? "/deliveries" : `/sales?type=${doc.type}`;
  return <>
    <p><Link href={`/${locale}/admin${back}`}>{fr ? "Retour à la liste" : "Back to list"}</Link></p>
    <p className="muted">{documentTitles[doc.type][fr ? 1 : 0]}</p>
    <h1>{doc.reference}</h1>
    <p>{doc.status}</p>
    {(officialDocument(doc) || draft) && <div className="employee-actions">
      <a className="button" href={pdf} target="_blank" rel="noreferrer">{draft ? (fr ? "Aperçu du brouillon" : "Preview draft") : (fr ? "Voir ou imprimer le PDF" : "View or print PDF")}</a>
      {!draft && <><a className="button" href={pdf + "&download=1"}>{fr ? "Télécharger le PDF" : "Download PDF"}</a>
        <InvoiceShareButton href={pdf} reference={doc.reference} locale={locale} /></>}
      {canRecordPayment && <Link className="button" href={`/${locale}/admin/payments#record-payment`}>{fr ? "Enregistrer un paiement" : "Record payment"}</Link>}
    </div>}
    {model.parties?.map(party => <section className="panel" key={party.title}><h2>{party.title}</h2><p style={{ whiteSpace: "pre-line" }}>{party.text}</p></section>)}
    {model.table && <div className="table-wrap"><table>
      <thead><tr>{model.table.columns.map(column => <th key={column.title}>{column.title}</th>)}</tr></thead>
      <tbody>{model.table.rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody>
    </table></div>}
    {!!model.totals?.length && <section className="panel">{model.totals.map(total => <p key={total.title}>{total.title} · <strong>{total.value}</strong></p>)}</section>}
  </>;
}
