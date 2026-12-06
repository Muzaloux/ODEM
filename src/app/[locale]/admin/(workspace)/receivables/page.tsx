import Link from "next/link";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { auth } from "@/auth";
import { agingBucket } from "@/features/finance/math";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

const bucketKeys = ["notDue", "days1to30", "days31to60", "days61to90", "over90"] as const;
type Bucket = Record<(typeof bucketKeys)[number], Prisma.Decimal>;
function emptyBucket(): Bucket { return { notDue: new Prisma.Decimal(0), days1to30: new Prisma.Decimal(0), days31to60: new Prisma.Decimal(0), days61to90: new Prisma.Decimal(0), over90: new Prisma.Decimal(0) }; }

export default async function ReceivablesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params; const session = await auth();
  if (!session?.user) redirect(`/${locale}/login`);
  if (!(await hasPermission(session.user.id, "reports.view"))) redirect(`/${locale}/admin`);
  const invoices = await prisma.commercialDocument.findMany({ where: { type: "INVOICE", status: "ISSUED" }, include: { customer: { select: { id: true, reference: true, registeredName: true } }, paymentAllocations: { where: { payment: { status: "CONFIRMED" } }, select: { amount: true } } }, orderBy: { dueAt: "asc" }, take: 500 });
  const now = new Date(); const grouped = new Map<string, Bucket>(); const open: { invoice: typeof invoices[number]; outstanding: Prisma.Decimal; bucket: keyof Bucket }[] = [];
  for (const invoice of invoices) {
    const paid = invoice.paymentAllocations.reduce((sum, row) => sum.add(row.amount), new Prisma.Decimal(0));
    const outstanding = Prisma.Decimal.max(new Prisma.Decimal(0), invoice.total.sub(paid));
    if (outstanding.isZero()) continue;
    const bucket = agingBucket(invoice.dueAt, now); const totals = grouped.get(invoice.currency) ?? emptyBucket(); totals[bucket] = totals[bucket].add(outstanding); grouped.set(invoice.currency, totals); open.push({ invoice, outstanding, bucket });
  }
  const fr = locale === "fr";
  const labels: Record<keyof Bucket, string> = fr ? { notDue: "Non échues", days1to30: "1–30 jours", days31to60: "31–60 jours", days61to90: "61–90 jours", over90: "Plus de 90 jours" } : { notDue: "Not due", days1to30: "1–30 days", days31to60: "31–60 days", days61to90: "61–90 days", over90: "Over 90 days" };
  return <><p className="muted">{fr ? "Rapports / Créances" : "Reports / Receivables"}</p><h1>{fr ? "Créances clients" : "Accounts receivable"}</h1><p className="muted">{fr ? "Les créances sont calculées à partir des factures émises et des affectations de paiements confirmés." : "Receivables are derived from issued invoices and confirmed payment allocations."}</p>{[...grouped.entries()].map(([currency, buckets]) => <div className="grid" key={currency}><div className="panel"><p className="muted">{fr ? "Devise" : "Currency"}</p><h2>{currency}</h2></div>{bucketKeys.map((key) => <section className="panel" key={key}><p className="muted">{labels[key]}</p><h2>{buckets[key].toFixed(2)}</h2></section>)}</div>)}<div className="table-wrap"><table><thead><tr><th>{fr ? "Facture" : "Invoice"}</th><th>{fr ? "Client" : "Customer"}</th><th>{fr ? "Échéance" : "Due date"}</th><th>{fr ? "Retard" : "Aging"}</th><th>{fr ? "Solde" : "Outstanding"}</th></tr></thead><tbody>{open.map(({ invoice, outstanding, bucket }) => <tr key={invoice.id}><td>{invoice.reference}</td><td><Link className="text-link" href={`/${locale}/admin/customers/${invoice.customer?.id}`}>{invoice.customer?.registeredName}</Link></td><td>{invoice.dueAt?.toLocaleDateString(fr ? "fr-CM" : "en-GB") ?? "—"}</td><td>{labels[bucket]}</td><td>{outstanding.toFixed(2)} {invoice.currency}</td></tr>)}</tbody></table>{open.length === 0 && <p className="muted">{fr ? "Aucune facture ouverte." : "No open invoices."}</p>}</div></>;
}
