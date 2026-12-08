import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { officialDocument, object } from "@/features/documents/commercial";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const types = {
  quotations: "QUOTATION",
  orders: "SALES_ORDER",
  invoices: "INVOICE",
  deliveries: "DELIVERY_NOTE",
} as const;

export default async function PortalDocumentDetail({
  params,
}: {
  params: Promise<{ locale: string; section: string; id: string }>;
}) {
  const [{ locale, section, id }, session] = await Promise.all([
    params,
    auth(),
  ]);
  if (!session?.user?.customerId) redirect(`/${locale}/portal/status`);
  if (!Object.hasOwn(types, section)) notFound();
  const doc = await prisma.commercialDocument.findFirst({
    where: {
      id,
      customerId: session.user.customerId,
      type: types[section as keyof typeof types],
      status: { not: "DRAFT" },
    },
    select: {
      id: true,
      reference: true,
      type: true,
      status: true,
      currency: true,
      snapshot: true,
      lines: true,
      subtotal: true,
      discountTotal: true,
      taxTotal: true,
      total: true,
      issuedAt: true,
      dueAt: true,
      validUntil: true,
      notes: true,
      createdAt: true,
    },
  });
  if (!doc) notFound();

  const fr = locale === "fr";
  const snapshot =
    doc.snapshot &&
    typeof doc.snapshot === "object" &&
    !Array.isArray(doc.snapshot)
      ? (doc.snapshot as Record<string, unknown>)
      : {};
  const lineItems = Array.isArray(doc.lines)
    ? (doc.lines as Record<string, unknown>[])
    : [];
  const fmt = (value: unknown) =>
    new Intl.NumberFormat(fr ? "fr-CM" : "en-CM", {
      style: "currency",
      currency: doc.currency,
      maximumFractionDigits: 0,
    }).format(Number(value ?? 0));
  const date = (value: Date | null) =>
    value
      ? new Intl.DateTimeFormat(fr ? "fr-CM" : "en-CM", {
          dateStyle: "medium",
          timeZone: "Africa/Douala",
        }).format(value)
      : "—";
  const label =
    section === "orders"
      ? fr
        ? "Commande"
        : "Order"
      : section === "invoices"
        ? fr
          ? "Facture"
          : "Invoice"
        : section === "deliveries"
          ? fr
            ? "Bon de livraison"
            : "Delivery note"
          : fr
            ? "Devis"
            : "Quotation";
  const customerName = String(
    object(snapshot.customer).registeredName ?? snapshot.customerName ?? snapshot.tradingName ?? "ODEM customer",
  );
  const dueDate = doc.dueAt ?? doc.validUntil;
  const delivery = doc.type === "DELIVERY_NOTE";
  const pdf = `/api/portal/documents/${doc.id}/pdf?lang=${locale}`;

  return (
    <div className="container portal-page">
      <nav className="portal-breadcrumb">
        <Link href={`/${locale}/portal/${section}`}>{label}</Link>
        <span>/</span>
        <span>{doc.reference}</span>
      </nav>
      <div className="portal-page-heading">
        <div>
          <p className="eyebrow">{label.toUpperCase()}</p>
          <h1>{doc.reference}</h1>
          <p>
            {fr
              ? "Document commercial de votre entreprise"
              : "Commercial document for your business"}
          </p>
        </div>
        <span className="portal-doc-status">
          {doc.status.replaceAll("_", " ")}
        </span>
      </div>
      {officialDocument(doc) && <div className="employee-actions">
        <a className="button" href={pdf} target="_blank" rel="noreferrer">{fr ? "Voir le PDF" : "View PDF"}</a>
        <a className="button" href={pdf + "&download=1"}>{fr ? "Télécharger le PDF" : "Download PDF"}</a>
      </div>}
      <section className="portal-document-card">
        <dl className="portal-document-meta">
          <div>
            <dt>{fr ? "Date" : "Date"}</dt>
            <dd>{date(doc.issuedAt ?? doc.createdAt)}</dd>
          </div>
          <div>
            <dt>{fr ? "Client" : "Customer"}</dt>
            <dd>{customerName}</dd>
          </div>
          <div>
            <dt>{fr ? "Échéance" : "Due date"}</dt>
            <dd>{date(dueDate)}</dd>
          </div>
        </dl>
        <div className="portal-table-wrap">
          <table>
            <thead>
              <tr>
                <th>{fr ? "Article" : "Item"}</th>
                <th>{fr ? "Quantité" : "Quantity"}</th>
                {!delivery && <><th>{fr ? "Prix unitaire" : "Unit price"}</th><th>Total</th></>}
              </tr>
            </thead>
            <tbody>
              {lineItems.map((line, index) => (
                <tr key={String(line.id ?? index)}>
                  <td>
                    {String(
                      line.description ??
                        line.productName ??
                        line.name ??
                        (fr ? "Article" : "Item"),
                    )}
                  </td>
                  <td>{String((delivery ? line.deliveredQuantity ?? line.baseQuantity : line.quantity) ?? "—")}</td>
                  {!delivery && <><td>{fmt(line.unitPrice)}</td><td>{fmt(line.lineSubtotal ?? line.lineTotal ?? line.total)}</td></>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!delivery && <div className="portal-document-totals">
          <p>
            <span>{fr ? "Sous-total" : "Subtotal"}</span>
            <strong>{fmt(doc.subtotal)}</strong>
          </p>
          <p>
            <span>{fr ? "Remise" : "Discount"}</span>
            <strong>{fmt(doc.discountTotal)}</strong>
          </p>
          <p>
            <span>{fr ? "Taxes" : "Tax"}</span>
            <strong>{fmt(doc.taxTotal)}</strong>
          </p>
          <p className="portal-document-grand-total">
            <span>{fr ? "Total" : "Total"}</span>
            <strong>{fmt(doc.total)}</strong>
          </p>
        </div>
        }
        {doc.notes ? <p className="portal-document-note">{doc.notes}</p> : null}
      </section>
      <p className="portal-document-help">
        {fr
          ? "Pour toute question concernant ce document, contactez l’équipe commerciale ODEM."
          : "For questions about this document, contact the ODEM commercial team."}{" "}
        <Link href={`/${locale}/portal/support`}>
          {fr ? "Demander de l’aide →" : "Get support →"}
        </Link>
      </p>
    </div>
  );
}
