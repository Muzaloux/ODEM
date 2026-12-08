import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export default async function CustomerStatementPage({ params }: { params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user?.customerId) redirect(`/${locale}/portal/status`);
  const fr = locale === "fr";
  const entries = await prisma.customerAccountEntry.findMany({ where: { customerId: session.user.customerId }, orderBy: [{ occurredAt: "asc" }, { id: "asc" }], select: { id: true, occurredAt: true, sourceType: true, description: true, direction: true, amount: true, currency: true, document: { select: { reference: true } } } });
  const balances = new Map<string, number>();
  const rows = entries.map((entry) => {
    const amount = Number(entry.amount) * entry.direction;
    const balance = (balances.get(entry.currency) ?? 0) + amount;
    balances.set(entry.currency, balance);
    return { ...entry, amount, balance };
  }).reverse();
  const currency = (value: number, code: string) => new Intl.NumberFormat(fr ? "fr-CM" : "en-CM", { style: "currency", currency: code, maximumFractionDigits: 0 }).format(value);
  return <div className="container portal-page"><div className="portal-page-heading"><div><p className="eyebrow">ODEM · {fr ? "RELEVÉ CLIENT" : "CUSTOMER STATEMENT"}</p><h1>{fr ? "Relevé de compte" : "Account statement"}</h1><p>{fr ? "Historique des écritures comptabilisées associées à votre entreprise." : "Posted account entries associated with your business."}</p></div><a className="button" href={`/api/portal/statement-pdf?lang=${locale}`}>{fr ? "Télécharger le relevé PDF" : "Download statement PDF"}</a></div>{rows.length ? <><div className="portal-table-wrap"><table><thead><tr><th>{fr ? "Date" : "Date"}</th><th>{fr ? "Description" : "Description"}</th><th>{fr ? "Référence" : "Reference"}</th><th>{fr ? "Débit / crédit" : "Debit / credit"}</th><th>{fr ? "Solde courant" : "Running balance"}</th></tr></thead><tbody>{rows.map((entry) => <tr key={entry.id}><td>{new Intl.DateTimeFormat(fr ? "fr-CM" : "en-CM", { dateStyle: "medium", timeZone: "Africa/Douala" }).format(entry.occurredAt)}</td><td>{entry.description || entry.sourceType.replaceAll("_", " ")}</td><td>{entry.document?.reference ?? "—"}</td><td>{entry.amount > 0 ? "+" : "−"}{currency(Math.abs(entry.amount), entry.currency)}</td><td>{currency(entry.balance, entry.currency)}</td></tr>)}</tbody></table></div><div className="portal-profile-card portal-statement-balances"><h2>{fr ? "Soldes par devise" : "Balances by currency"}</h2>{Array.from(balances.entries()).map(([code, amount]) => <p key={code}><strong>{currency(amount, code)}</strong></p>)}</div></> : <div className="portal-empty-inline"><h2>{fr ? "Aucune écriture de compte" : "No account entries yet"}</h2><p>{fr ? "Les écritures apparaîtront ici lorsqu’elles seront publiées dans le compte client." : "Entries will appear when they are posted to your customer account."}</p></div>}</div>;
}
