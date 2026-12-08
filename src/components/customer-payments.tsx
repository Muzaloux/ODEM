"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

type Customer = { id: string; reference: string; registeredName: string; preferredCurrency: string };
type Account = { id: string; name: string; currency: string };
type Invoice = { id: string; reference: string; customerId: string; currency: string; remaining: string };
type Payment = { id: string; reference: string; status: string; method: string; amount: string; currency: string; customer: { registeredName: string }; financialAccount: { name: string } };

const methods = [
  ["CASH", "Cash", "Espèces"], ["BANK_TRANSFER", "Bank transfer", "Virement bancaire"],
  ["MTN_MOBILE_MONEY", "MTN Mobile Money", "MTN Mobile Money"], ["ORANGE_MONEY", "Orange Money", "Orange Money"],
  ["CHEQUE", "Cheque", "Chèque"], ["OTHER", "Other", "Autre"],
];

function cents(value: string) {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
}

export function CustomerPayments({ initial, customers, accounts, invoices, locale }: { initial: Payment[]; customers: Customer[]; accounts: Account[]; invoices: Invoice[]; locale: string }) {
  const router = useRouter();
  const pending = useRef(false);
  const [customerId, setCustomerId] = useState("");
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ text: string; error: boolean }>();
  const [lastReceipt, setLastReceipt] = useState<{ id: string; reference: string }>();
  const [busy, setBusy] = useState(false);
  const t = (en: string, fr: string) => locale === "fr" ? fr : en;
  const customer = customers.find((item) => item.id === customerId);
  const eligibleInvoices = invoices.filter((item) => item.customerId === customerId && item.currency === customer?.preferredCurrency);
  const allowedAccounts = accounts.filter((item) => item.currency === customer?.preferredCurrency);

  async function request(path: string, value?: unknown) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setNotice(undefined);
    try {
      const response = await fetch("/api/admin/customer-payments" + path, {
        method: "POST", ...(value ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) } : {}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Could not save the payment.", "Paiement non enregistré."));
      return data;
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : t("Could not save the payment.", "Paiement non enregistré."), error: true });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!customer) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const amount = String(data.get("amount")).replace(",", ".");
    const paymentTotal = cents(amount);
    let allocated = BigInt(0);
    const selected = [];
    for (const invoice of eligibleInvoices) {
      const value = allocations[invoice.id]?.trim().replace(",", ".");
      if (!value) continue;
      const parsed = cents(value);
      if (parsed === null || parsed <= BigInt(0) || parsed > (cents(invoice.remaining) ?? BigInt(0))) {
        setNotice({ text: t("Check each allocation against the invoice balance.", "Vérifiez chaque affectation par rapport au solde de la facture."), error: true });
        return;
      }
      allocated += parsed;
      selected.push({ invoiceId: invoice.id, amount: value });
    }
    if (paymentTotal === null || paymentTotal <= BigInt(0) || paymentTotal < allocated) {
      setNotice({ text: t("The payment must be positive and cover its allocations.", "Le paiement doit être positif et couvrir ses affectations."), error: true });
      return;
    }
    const result = await request("", {
      customerId, financialAccountId: data.get("account"), method: data.get("method"),
      externalReference: data.get("reference") || undefined,
      amount, currency: customer.preferredCurrency, allocations: selected,
    });
    if (!result) return;
    setNotice({ text: `${result.reference} · ${t("Draft saved", "Brouillon enregistré")}`, error: false });
    form.reset();
    setCustomerId("");
    setAllocations({});
    router.refresh();
  }

  async function act(payment: Payment, action: "confirm" | "reverse") {
    let value;
    if (action === "confirm") {
      if (!window.confirm(t("Confirm this payment?", "Confirmer ce paiement ?"))) return;
    } else {
      const reason = window.prompt(t("Reason for reversal and recorded refund", "Motif de l’annulation et du remboursement enregistré"));
      if (!reason?.trim()) return;
      value = { reason };
    }
    const result = await request(`/${payment.id}/${action}`, value);
    if (!result) return;
    if (result.receipt?.id) setLastReceipt(result.receipt);
    setNotice({ text: result.receipt?.reference ?? t("Payment reversed.", "Paiement annulé."), error: false });
    router.refresh();
  }

  function actions(item: Payment) {
    if (item.status === "DRAFT") return <button className="admin-secondary-action" disabled={busy} onClick={() => void act(item, "confirm")}>{t("Confirm", "Confirmer")}</button>;
    if (item.status === "CONFIRMED") return <button className="admin-secondary-action" disabled={busy} onClick={() => void act(item, "reverse")}>{t("Reverse / refund", "Annuler / rembourser")}</button>;
    return null;
  }

  return <>
    {lastReceipt && <Link className="employee-record-action" href={`/${locale}/admin/sales/${lastReceipt.id}`}>{t("Open receipt", "Ouvrir le reçu")} · {lastReceipt.reference}</Link>}
    {notice && <p className="panel" role={notice.error ? "alert" : "status"}>{notice.text}</p>}
    <details className="panel document-create" id="record-payment">
      <summary>{t("Record customer payment", "Enregistrer un paiement reçu")}</summary>
      <form className="form" onSubmit={record}>
        <div className="form-row">
          <label>{t("Customer", "Client")}<select required value={customerId} onChange={(event) => { setCustomerId(event.target.value); setAllocations({}); }}>
            <option value="">{t("Choose a customer", "Choisir un client")}</option>
            {customers.map((item) => <option key={item.id} value={item.id}>{item.reference} · {item.registeredName}</option>)}
          </select></label>
          <label>{t("Receiving account", "Compte de réception")}<select name="account" required key={customer?.preferredCurrency ?? ""} defaultValue="">
            <option value="">{t("Choose an account", "Choisir un compte")}</option>
            {allowedAccounts.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.currency}</option>)}
          </select></label>
          <label>{t("Method", "Mode")}<select name="method">{methods.map(([value, en, fr]) => <option key={value} value={value}>{t(en, fr)}</option>)}</select></label>
          <label>{t("Amount", "Montant")}<input name="amount" required pattern="[0-9]+([.,][0-9]{1,2})?" inputMode="decimal" /></label>
          <label>{t("Payment reference", "Référence du paiement")}<input name="reference" maxLength={160} /></label>
        </div>
        {eligibleInvoices.length > 0 && <fieldset><legend>{t("Allocate to invoices", "Affecter aux factures")}</legend>
          <p className="muted">{t("Any unallocated amount remains a customer advance.", "Le solde non affecté reste une avance client.")}</p>
          {eligibleInvoices.map((invoice) => <label className="form-row" key={invoice.id}>
            {invoice.reference} · {t("Due", "Solde dû")} {invoice.remaining} {invoice.currency}
            <input aria-label={`${t("Amount allocated to", "Montant affecté à")} ${invoice.reference}`} inputMode="decimal" placeholder="0.00"
              value={allocations[invoice.id] ?? ""} onChange={(event) => setAllocations((current) => ({ ...current, [invoice.id]: event.target.value }))} />
          </label>)}
        </fieldset>}
        <button type="submit" disabled={busy || !allowedAccounts.length}>{t("Save as draft", "Enregistrer en brouillon")}</button>
      </form>
    </details>
    {!initial.length && <p className="muted">{t("No payments recorded.", "Aucun paiement enregistré.")}</p>}
    {initial.length > 0 && <>
      <div className="employee-record-cards">{initial.map((item) => <article className="employee-record-card" key={item.id}>
        <strong>{item.reference}</strong><p>{item.customer.registeredName}</p>
        <p>{item.amount} {item.currency} · {item.status}</p><p>{item.financialAccount.name}</p>{actions(item)}
      </article>)}</div>
      <div className="table-wrap employee-desktop-table"><table><thead><tr>
        <th>{t("Reference", "Référence")}</th><th>{t("Customer", "Client")}</th><th>{t("Account", "Compte")}</th>
        <th>{t("Amount", "Montant")}</th><th>{t("Status", "Statut")}</th><th>Actions</th>
      </tr></thead><tbody>{initial.map((item) => <tr key={item.id}>
        <td>{item.reference}<br /><small>{item.method.replaceAll("_", " ")}</small></td><td>{item.customer.registeredName}</td>
        <td>{item.financialAccount.name}</td><td>{item.amount} {item.currency}</td><td>{item.status}</td><td>{actions(item)}</td>
      </tr>)}</tbody></table></div>
    </>}
  </>;
}
