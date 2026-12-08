"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { useVariantPicker } from "@/components/use-variant-picker";
import type { PickerVariant } from "@/features/catalogue/variant-picker";

type Mode = "receptions" | "dispatches" | "transfers";

export function StockReception({ variants, warehouses, locale, mode = "receptions" }: {
  variants: PickerVariant[]; warehouses: { id: string; name: string }[]; locale: string; mode?: Mode;
}) {
  const word = (en: string, fr: string) => locale === "fr" ? fr : en;
  const reception = mode === "receptions";
  const transfer = mode === "transfers";
  const title = reception ? word("Receive stock", "Réceptionner du stock")
    : transfer ? word("Transfer stock", "Transférer du stock") : word("Dispatch stock", "Expédier du stock");
  const router = useRouter();
  const retry = useRef<{ body: string; key: string } | null>(null);
  const pending = useRef(false);
  const [query, setQuery] = useState("");
  const [variant, setVariant] = useState<PickerVariant>();
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { matches, loading, failed, retry: retrySearch } = useVariantPicker(locale, query, variants);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!variant || pending.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const warehouseId = fields.get("warehouse");
    const reference = fields.get("reference") || undefined;
    const note = fields.get("notes") || undefined;
    const items = [{
      variantId: variant.id, packagingId: fields.get("packaging") || undefined,
      quantity: String(fields.get("quantity")).replace(",", "."),
      batch: reception && variant.batch ? { lotNumber: fields.get("lot"), expiryDate: fields.get("expiry") || undefined } : undefined,
    }];
    const payload = transfer ? { sourceWarehouseId: warehouseId, destinationWarehouseId: fields.get("destination"), notes: note, items }
      : reception ? { warehouseId, supplierReference: reference, items }
      : { warehouseId, externalReference: reference, reason: note, items };
    const body = JSON.stringify(payload);
    if (retry.current?.body !== body) retry.current = { body, key: crypto.randomUUID() };
    pending.current = true;
    setBusy(true);
    setError("");
    setResult("");
    try {
      const response = await fetch("/api/admin/inventory/" + mode, {
        method: "POST", body, headers: { "Content-Type": "application/json", "Idempotency-Key": retry.current.key },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? word("Could not record stock movement.", "Mouvement non enregistré."));
      retry.current = null;
      form.reset();
      setQuery("");
      setVariant(undefined);
      setResult(`${(reception ? word("Reception recorded", "Réception enregistrée") : word("Stock movement recorded", "Mouvement de stock enregistré"))} · ${data.reference}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : word("Retry this stock movement.", "Réessayez ce mouvement de stock."));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <details id={reception ? "receive-stock" : mode} className="panel document-create">
    <summary>{title}</summary>
    <form className="form" onSubmit={submit}>
      <div className="form-row">
        <label>{word("Find a product", "Trouver un produit")}<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={word("Name, SKU or barcode", "Nom, SKU ou code-barres")} /></label>
        <label>{word("Product", "Produit")}<select required value={variant?.id ?? ""} onChange={(event) => setVariant(matches.find((item) => item.id === event.target.value))}>
          <option value="">{word("Select a product", "Sélectionner un produit")}</option>
          {variant && !matches.some((item) => item.id === variant.id) && <option value={variant.id}>{variant.label}</option>}
          {matches.map((item) => <option key={item.id} value={item.id}>{item.label}{item.sku ? " · " + item.sku : ""}</option>)}
        </select></label>
        <label>{transfer ? word("Source warehouse", "Entrepôt d’origine") : word("Warehouse", "Entrepôt")}<select name="warehouse" required defaultValue=""><option value="">{word("Select warehouse", "Sélectionner un entrepôt")}</option>{warehouses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        {transfer && <label>{word("Destination warehouse", "Entrepôt de destination")}<select name="destination" required defaultValue=""><option value="">{word("Select warehouse", "Sélectionner un entrepôt")}</option>{warehouses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
        <label>{word("Packaging", "Conditionnement")}<select name="packaging" key={variant?.id}><option value="">{word("Base unit", "Unité de base")}</option>{variant?.packages.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <label>{word("Quantity", "Quantité")}<input name="quantity" required inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,4})?" /></label>
        {!transfer && <label>{reception ? word("Supplier reference", "Référence fournisseur") : word("External reference", "Référence externe")}<input name="reference" maxLength={160} /></label>}
        {!reception && <label>{transfer ? "Notes" : word("Reason", "Motif")}<input name="notes" required={!transfer} minLength={3} maxLength={500} /></label>}
        {reception && variant?.batch && <label>{word("Lot number", "Numéro de lot")}<input name="lot" required maxLength={100} /></label>}
        {reception && variant?.batch && <label>{word("Expiry date", "Date d’expiration")}<input name="expiry" type="date" required={variant.expiry} /></label>}
      </div>
      {loading && <p role="status">{word("Searching…", "Recherche…")}</p>}
      {failed && <button type="button" className="admin-secondary-action" onClick={retrySearch}>{word("Retry search", "Relancer la recherche")}</button>}
      <button type="submit" disabled={busy || !variant}>{busy ? word("Recording…", "Enregistrement…") : (reception ? word("Record reception", "Enregistrer la réception") : word("Record movement", "Enregistrer le mouvement"))}</button>
      {result && <p role="status">{result}</p>}{error && <p role="alert">{error}</p>}
    </form>
  </details>;
}
