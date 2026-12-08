import Link from "next/link";
import { redirect } from "next/navigation";
import { ExpenseCreateForm } from "@/components/expense-create-form";
import { auth } from "@/auth";
import { Prisma } from "@/generated/prisma/client";
import { getPermissions } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export default async function FinancePage({ params }: { params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user) redirect(`/${locale}/admin/login`);
  const userId = session.user.id;
  const permissions = await getPermissions(userId);
  const canAccounts = permissions.has("finance.accounts.view");
  const canExpenses = permissions.has("expenses.view");
  if (!canAccounts && !canExpenses) redirect(`/${locale}/admin`);
  const canCreateExpenses = permissions.has("expenses.create");
  const [accounts, transactions, expenses, categories] = await Promise.all([
    canAccounts ? prisma.financialAccount.findMany({ where: { active: true }, select: { id: true, name: true, currency: true }, orderBy: { name: "asc" } }) : [],
    canAccounts ? prisma.financialTransaction.groupBy({ by: ["financialAccountId", "direction"], _sum: { amount: true } }) : [],
    canExpenses ? prisma.expense.findMany({
      where: permissions.has("expenses.viewAll") ? {} : { createdById: userId },
      select: { id: true, reference: true, description: true, amount: true, currency: true, status: true },
      orderBy: { expenseDate: "desc" }, take: 30,
    }) : [],
    canCreateExpenses ? prisma.expenseCategory.findMany({ where: { active: true }, select: { id: true, nameEn: true, nameFr: true }, orderBy: { nameEn: "asc" } }) : [],
  ]);
  const totals = new Map<string, Prisma.Decimal>();
  for (const item of transactions) {
    totals.set(item.financialAccountId, (totals.get(item.financialAccountId) ?? new Prisma.Decimal(0)).add(item._sum.amount?.mul(item.direction) ?? 0));
  }
  const fr = locale === "fr";
  const format = (value: Prisma.Decimal | number, currency: string) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(Number(value));
  return <>
    <h1>Finance</h1>
    <div className="employee-actions">
      {permissions.has("reports.view") && <Link className="button" href={`/${locale}/admin/receivables`}>{fr ? "Créances clients" : "Receivables"}</Link>}
      {permissions.has("payments.manage") && <Link className="button" href={`/${locale}/admin/payments`}>{fr ? "Paiements clients" : "Customer payments"}</Link>}
    </div>
    {canAccounts && <section><h2>{fr ? "Soldes des comptes" : "Account balances"}</h2>
      <div className="admin-kpi-grid employee-finance-grid">{accounts.map((item) => <article key={item.id} className="admin-kpi-card"><span>{item.name}</span><strong>{format(totals.get(item.id) ?? 0, item.currency)}</strong></article>)}</div>
      {!accounts.length && <p>{fr ? "Aucun compte actif." : "No active accounts."}</p>}
    </section>}
    {canCreateExpenses && <ExpenseCreateForm locale={locale} categories={categories.map((item) => ({ id: item.id, name: fr ? item.nameFr : item.nameEn }))} />}
    {canExpenses && <section><h2>{fr ? "Dépenses récentes" : "Recent expenses"}</h2>
      <div className="employee-list">{expenses.map((item) => <article key={item.id} className="employee-record-card"><strong>{item.reference} · {item.description}</strong><p>{format(item.amount, item.currency)} · {item.status}</p></article>)}</div>
      {!expenses.length && <p>{fr ? "Aucune dépense enregistrée." : "No expenses recorded."}</p>}
    </section>}
  </>;
}
