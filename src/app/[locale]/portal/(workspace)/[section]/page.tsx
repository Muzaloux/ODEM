import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const sections = {
  quotations: { type: "QUOTATION", en: "Quotations", fr: "Devis", detail: "quotations" },
  orders: { type: "SALES_ORDER", en: "Orders", fr: "Commandes", detail: "orders" },
  invoices: { type: "INVOICE", en: "Invoices", fr: "Factures", detail: "invoices" },
  deliveries: { type: "DELIVERY_NOTE", en: "Deliveries", fr: "Livraisons", detail: "deliveries" },
} as const;

export default async function PortalDocumentList({ params }: { params: Promise<{ locale: string; section: string }> }) {
  const [{ locale, section }, session] = await Promise.all([params, auth()]);
  if (!session?.user?.customerId) redirect(`/${locale}/portal/status`);
  if (!Object.hasOwn(sections, section)) notFound();
  const config = sections[section as keyof typeof sections];
  const fr = locale === "fr";
  const docs = await prisma.commercialDocument.findMany({
    where: { customerId: session.user.customerId, type: config.type, status: { not: "DRAFT" } },
    orderBy: [{ issuedAt: "desc" }, { createdAt: "desc" }], take: 100,
    select: { id: true, reference: true, status: true, currency: true, total: true, issuedAt: true, dueAt: true, validUntil: true, createdAt: true },
  });
  const currency = (value: number, code: string) => new Intl.NumberFormat(fr ? "fr-CM" : "en-CM", { style: "currency", currency: code, maximumFractionDigits: 0 }).format(value);
  const date = (value: Date | null) => value ? new Intl.DateTimeFormat(fr ? "fr-CM" : "en-CM", { dateStyle: "medium", timeZone: "Africa/Douala" }).format(value) : "—";
  return <div className="container portal-page"><div className="portal-page-heading"><div><p className="eyebrow">ODEM · {fr ? "VOTRE COMPTE" : "YOUR ACCOUNT"}</p><h1>{fr ? config.fr : config.en}</h1><p>{fr ? "Consultez les documents commerciaux associés à votre entreprise." : "Review the commercial documents associated with your business."}</p></div></div>
    {docs.length ? <div className="portal-table-wrap"><table><thead><tr><th>{fr ? "Référence" : "Reference"}</th><th>{fr ? "Date d’émission" : "Issued"}</th><th>{fr ? "Échéance / validité" : "Due / valid until"}</th><th>{fr ? "Montant" : "Amount"}</th><th>{fr ? "Statut" : "Status"}</th><th></th></tr></thead><tbody>{docs.map((doc) => <tr key={doc.id}><td>{doc.reference}</td><td>{date(doc.issuedAt ?? doc.createdAt)}</td><td>{date(doc.dueAt ?? doc.validUntil)}</td><td>{currency(Number(doc.total), doc.currency)}</td><td><span className="portal-doc-status">{doc.status.replaceAll("_", " ")}</span></td><td><Link href={`/${locale}/portal/${config.detail}/${doc.id}`}>{fr ? "Consulter →" : "View →"}</Link></td></tr>)}</tbody></table></div> : <div className="portal-empty-inline"><h2>{fr ? "Aucun document pour le moment" : "No documents yet"}</h2><p>{fr ? "Les documents apparaîtront ici lorsqu’ils auront été créés et émis par l’équipe ODEM." : "Documents will appear here after the ODEM team creates and issues them."}</p>{section === "quotations" ? <Link href={`/${locale}/portal/quotation-basket`}>{fr ? "Préparer une demande de devis →" : "Prepare a quotation request →"}</Link> : <Link href={`/${locale}/portal`}>{fr ? "Retour à l’aperçu →" : "Back to overview →"}</Link>}</div>}
  </div>;
}
