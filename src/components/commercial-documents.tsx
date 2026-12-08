"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import type { PickerVariant } from "@/features/catalogue/variant-picker";
import { useVariantPicker } from "@/components/use-variant-picker";

type Customer = { id: string; reference: string; registeredName: string; preferredCurrency: string };
export type CommercialRow = { id: string; reference: string; type: string; status: string; currency: string; total: string; customer: { registeredName: string } | null; createdAt: string };
type Preview = { currency: string; subtotal: string; tax: string; total: string; lines: { unitPrice: string; lineSubtotal: string; taxAmount: string }[] };
type Line = { id: number; variantId: string; packagingId: string; quantity: string };
type Props = {
  initial: CommercialRow[];
  customers: Customer[];
  variants: PickerVariant[];
  defaultType: string;
  locale: string;
  canCreate: boolean;
  canIssue: boolean;
  canInvoiceOrder: boolean;
  initialVariantId?: string;
};

export function CommercialDocuments({ initial, customers, variants, defaultType, locale, canCreate, canIssue, canInvoiceOrder, initialVariantId }: Props) {
  const router = useRouter();
  const fr = locale === "fr";
  const word = (en: string, french: string) => fr ? french : en;
  const nextLine = useRef(1);
  const picker = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [customerId, setCustomerId] = useState("");
  const [lines, setLines] = useState<Line[]>(initialVariantId && variants.some(({ id }) => id === initialVariantId)
    ? [{ id: 0, variantId: initialVariantId, packagingId: "", quantity: "1" }] : []);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ key: string; result: Preview }>();
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<PickerVariant[]>([]);
  const catalog = new Map([...variants, ...chosen].map((item) => [item.id, item]));
  const { matches, loading, failed: searchFailed, retry } = useVariantPicker(locale, query, variants);

  const draftCustomer = customers.find(({ id }) => id === customerId);
  const draftBody = { type: defaultType, customerId, currency: draftCustomer?.preferredCurrency, lines: lines.map(({ variantId, packagingId, quantity }) => ({
    variantId, packagingId: packagingId || undefined, quantity: quantity.replace(",", "."),
  })) };
  const draftKey = JSON.stringify(draftBody);
  const currentPreview = preview?.key === draftKey ? preview.result : undefined;

  async function review() {
    const result = await mutate("/api/admin/commercial-documents/preview", draftBody);
    if (result) setPreview({ key: draftKey, result });
  }

  function updateLine(id: number, update: Partial<Line>) {
    setLines((current) => current.map((line) => line.id === id ? { ...line, ...update } : line));
  }
  async function mutate(url: string, value: unknown) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setNotice("");
    setFailed(false);
    try {
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? word("The request failed.", "La demande a échoué."));
      return data;
    } catch (error) {
      setFailed(true);
      setNotice(error instanceof Error ? error.message : word("Try again.", "Réessayez."));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draftCustomer || !lines.length) return;
    const form = new FormData(event.currentTarget);
    const data = await mutate("/api/admin/commercial-documents", {
      ...draftBody, dueAt: form.get("dueAt") || undefined, notes: form.get("notes") || undefined,
    });
    if (!data) return;
    setLines([]);
    setNotice(`${data.reference} · ${word("Draft saved", "Brouillon enregistré")}`);
    router.refresh();
  }
  async function act(id: string, action: string) {
    if (action === "ISSUE" && !window.confirm(word("Issue this document?", "Émettre ce document ?"))) return;
    const data = await mutate(`/api/admin/commercial-documents/${id}/action`, { action });
    if (!data) return;
    if (action === "ISSUE" && defaultType === "INVOICE") {
      router.push(`/${locale}/admin/sales/${id}?type=INVOICE`);
      return;
    }
    setNotice(data.invoice?.reference ?? data.salesOrder?.reference ?? word("Document updated.", "Document mis à jour."));
    router.refresh();
  }

  function actions(item: CommercialRow) {
    return <div className="employee-actions">
      <Link className="employee-record-action" href={`/${locale}/admin/sales/${item.id}?type=${item.type}`}>{word("View", "Voir")}</Link>
      {canIssue && item.status === "DRAFT" && <button className="admin-secondary-action" disabled={busy} onClick={() => void act(item.id, "ISSUE")}>{word("Issue", "Émettre")}</button>}
      {canIssue && item.type === "QUOTATION" && item.status === "ISSUED" && <button className="admin-secondary-action" disabled={busy} onClick={() => void act(item.id, "ACCEPT")}>{word("Accept", "Accepter")}</button>}
      {canInvoiceOrder && item.type === "SALES_ORDER" && item.status === "ISSUED" && <button className="admin-secondary-action" disabled={busy} onClick={() => void act(item.id, "CREATE_INVOICE")}>{word("Create invoice", "Créer une facture")}</button>}
    </div>;
  }

  return <>
    {notice && <p className="panel" role={failed ? "alert" : "status"}>{notice}</p>}
    {canCreate && <details id="create-document" className="panel document-create" open={Boolean(initialVariantId) || undefined}>
      <summary>{word("Create a document", "Créer un document")}</summary>
      <form className="form" onSubmit={create}>
        <label>{word("Customer", "Client")}<select required value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
          <option value="">{word("Select a customer", "Sélectionner un client")}</option>
          {customers.map((item) => <option key={item.id} value={item.id}>{item.reference} · {item.registeredName}</option>)}
        </select></label>
        {lines.map((line, index) => {
          const variant = catalog.get(line.variantId);
          return <fieldset className="employee-line" key={line.id}>
            <legend>{index + 1}. {variant?.label}</legend>
            <div className="form-row">
              <label>{word("Packaging", "Conditionnement")}<select value={line.packagingId} onChange={(event) => updateLine(line.id, { packagingId: event.target.value })}>
                <option value="">{word("Base unit", "Unité de base")}</option>
                {variant?.packages.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}
              </select></label>
              <label>{word("Quantity", "Quantité")}<input required inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,4})?" value={line.quantity} onChange={(event) => updateLine(line.id, { quantity: event.target.value })} /></label>
              <button type="button" className="admin-secondary-action" onClick={() => setLines((current) => current.filter(({ id }) => id !== line.id))}>{word("Remove line", "Retirer la ligne")}</button>
            </div>
            {currentPreview?.lines[index] && <p>{word("Unit price", "Prix unitaire")} · {currentPreview.lines[index].unitPrice} {currentPreview.currency} · {word("Line subtotal", "Sous-total")} {currentPreview.lines[index].lineSubtotal} {currentPreview.currency}</p>}
          </fieldset>;
        })}
        <button type="button" className="button" disabled={lines.length >= 100} onClick={() => { setQuery(""); picker.current?.showModal(); }}>{word("Add product", "Ajouter un produit")}</button>
        <div className="form-row">
          <label>{word("Due date", "Échéance")}<input name="dueAt" type="date" /></label>
          <label>Notes<textarea name="notes" maxLength={3000} /></label>
        </div>
        {currentPreview && <dl className="employee-invoice-preview">
          <div><dt>{word("Subtotal", "Sous-total")}</dt><dd>{currentPreview.subtotal} {currentPreview.currency}</dd></div>
          <div><dt>{word("Tax", "Taxes")}</dt><dd>{currentPreview.tax} {currentPreview.currency}</dd></div>
          <div><dt>Total</dt><dd>{currentPreview.total} {currentPreview.currency}</dd></div>
        </dl>}
        <div className="employee-doc-total"><span>{lines.length} · {word("Line items", "Lignes")}</span>
          <button type="button" className="admin-secondary-action" disabled={busy || !draftCustomer || !lines.length} onClick={() => void review()}>{word("Preview totals", "Aperçu des totaux")}</button>
          <button type="submit" disabled={busy || !lines.length}>{busy ? word("Saving…", "Enregistrement…") : word("Save draft", "Enregistrer le brouillon")}</button>
        </div>
        {notice && <p role={failed ? "alert" : "status"}>{notice}</p>}
      </form>
      <dialog ref={picker} className="employee-picker" aria-labelledby="product-picker-title">
        <div className="employee-actions"><h2 id="product-picker-title">{word("Choose a product", "Choisir un produit")}</h2><button className="admin-secondary-action" onClick={() => picker.current?.close()}>{word("Close", "Fermer")}</button></div>
        <input aria-label={word("Search products", "Rechercher des produits")} type="search" placeholder={word("Name, SKU or barcode", "Nom, SKU ou code-barres")} value={query} onChange={(event) => setQuery(event.target.value)} />
        <div className="employee-picker-results">{matches.map((item) => <button className="admin-secondary-action" key={item.id} onClick={() => {
          const id = nextLine.current++;
          setChosen((current) => current.some(({ id }) => id === item.id) ? current : [...current, item]);
          setLines((current) => [...current, { id, variantId: item.id, packagingId: "", quantity: "1" }]);
          picker.current?.close();
        }}>{item.label}{item.sku ? " · " + item.sku : ""}</button>)}</div>
        {loading && <p role="status">{word("Searching…", "Recherche…")}</p>}
        {searchFailed && <button className="admin-secondary-action" onClick={retry}>{word("Retry search", "Relancer la recherche")}</button>}
        {!matches.length && !loading && !searchFailed && <p>{word("No products found.", "Aucun produit trouvé.")}</p>}
      </dialog>
    </details>}
    {!initial.length && <p className="muted">{word("No documents yet.", "Aucun document.")}</p>}
    {initial.length > 0 && <>
      <div className="employee-record-cards">{initial.map((item) => <article className="employee-record-card" key={item.id}>
        <strong>{item.reference}</strong><p>{item.customer?.registeredName ?? "—"}</p><p>{item.total} {item.currency} · {item.status}</p>
        <small>{new Date(item.createdAt).toLocaleDateString(fr ? "fr-CM" : "en-GB", { timeZone: "Africa/Douala" })}</small>{actions(item)}
      </article>)}</div>
      <div className="table-wrap employee-desktop-table"><table>
        <thead><tr><th>{word("Reference", "Référence")}</th><th>{word("Customer", "Client")}</th><th>Total</th><th>{word("Status", "Statut")}</th><th>Actions</th></tr></thead>
        <tbody>{initial.map((item) => <tr key={item.id}><td>{item.reference}</td><td>{item.customer?.registeredName ?? "—"}</td><td>{item.total} {item.currency}</td><td>{item.status}</td><td>{actions(item)}</td></tr>)}</tbody>
      </table></div>
    </>}
  </>;
}
