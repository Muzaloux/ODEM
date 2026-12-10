"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type PriceRow = { id: string; variantId: string; packagingId: string; name: string; sku: string; category: string; brand: string; unit: string; factor: string; minimumQuantity: string; price: string; estimate: { amount: number; url: string; label: string } | null; cost: string; currency: string; image: string | null; imageAlt: string; updatedAt: string; priceReason: string; history: { previous: string | null; amount: string; currency: string; date: string; reason: string }[] };

export function PricingWorkspace({ locale, rows, canEdit, canViewCosts, canEditCosts }: { locale: string; rows: PriceRow[]; canEdit: boolean; canViewCosts: boolean; canEditCosts: boolean }) {
  const fr = locale === "fr";
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((row) => [row.id, row.price])));
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<PriceRow | null>(null);
  const [costValue, setCostValue] = useState("");
  const [minimum, setMinimum] = useState("1");
  const [reason, setReason] = useState("");
  const money = (amount: number) => new Intl.NumberFormat(fr ? "fr-FR" : "en-GB", { maximumFractionDigits: 2 }).format(amount) + " XAF";
  const changed = useMemo(() => rows.filter((row) => selected.includes(row.id) && values[row.id] !== row.price && /^\d+(?:\.\d{1,2})?$/.test(values[row.id] ?? "")), [rows, selected, values]);
  function exportCsv() {
    const csv = ["Variant ID,Packaging ID,Product,SKU,Category,Brand,Packaging,Units per package,Wholesale price,Minimum order quantity,Currency", ...rows.map((row) => [row.variantId, row.packagingId, row.name, row.sku, row.category, row.brand, row.unit, row.factor, row.price, "1", row.currency].map((v) => `"${v.replaceAll('"', '""')}"`).join(","))].join("\r\n");
    const href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); const link = document.createElement("a"); link.href = href; link.download = "odem-wholesale-prices.csv"; link.click(); URL.revokeObjectURL(href);
  }
  async function importCsv(file?: File) {
    if (!file) return;
    const text = await file.text();
    const parse = (line: string) => { const cells: string[] = []; let value = "", quoted = false; for (let i = 0; i < line.length; i++) { const char = line[i]; if (char === '"' && quoted && line[i + 1] === '"') { value += '"'; i++; } else if (char === '"') quoted = !quoted; else if (char === "," && !quoted) { cells.push(value); value = ""; } else value += char; } cells.push(value); return cells; };
    const [headerLine, ...lines] = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
    const headers = parse(headerLine ?? "").map((header) => header.trim().toLocaleLowerCase());
    const variantColumn = headers.indexOf("variant id"), packagingColumn = headers.indexOf("packaging id"), amountColumn = headers.indexOf("wholesale price");
    if (variantColumn < 0 || packagingColumn < 0 || amountColumn < 0) { setMessage(fr ? "Le CSV doit inclure Variant ID, Packaging ID et Wholesale price." : "CSV must include Variant ID, Packaging ID and Wholesale price columns."); return; }
    const next: Record<string, string> = { ...values }; const picked: string[] = [];
    for (const line of lines) { const cells = parse(line); const variantId = cells[variantColumn]?.trim(), packagingId = cells[packagingColumn]?.trim(), amount = cells[amountColumn]?.trim(); const row = rows.find((item) => item.variantId === variantId && item.packagingId === packagingId); if (row && /^\d+(?:\.\d{1,2})?$/.test(amount ?? "")) { next[row.id] = amount; picked.push(row.id); } }
    setValues(next); setSelected((current) => [...new Set([...current, ...picked])]); setMessage(fr ? `${picked.length} tarifs importés pour vérification. Vérifiez puis enregistrez la sélection.` : `${picked.length} prices imported for review. Check them, then save selected.`);
  }
  async function savePrice(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editing) return;
    setBusy(true); setMessage("");
    const payload = { variantId: editing.variantId, ...(editing.packagingId ? { packagingId: editing.packagingId } : {}), type: "WHOLESALE", amount: (event.currentTarget.elements.namedItem("amount") as HTMLInputElement).value, minimumQuantity: minimum, ...(reason.trim() ? { reason: reason.trim() } : {}) };
    const response = await fetch("/api/admin/product-prices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await response.json();
    if (!response.ok) { setBusy(false); setMessage(data.error ?? (fr ? "Impossible d’enregistrer le tarif." : "Unable to save price.")); return; }
    if (canEditCosts && costValue !== editing.cost && costValue !== "") {
      const costResponse = await fetch("/api/admin/product-prices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, type: "PURCHASE_COST", amount: costValue, reason: reason.trim() || "Purchase cost update" }) });
      const costData = await costResponse.json();
      if (!costResponse.ok) { setBusy(false); setMessage(costData.error ?? (fr ? "Le prix de gros est enregistré, mais le coût n’a pas pu être enregistré." : "Wholesale price saved, but purchase cost could not be saved.")); return; }
    }
    setBusy(false);
    setEditing(null); setReason(""); setMessage(fr ? "Tarif mis à jour." : "Price updated."); router.refresh();
  }
  async function bulkSave() {
    if (!changed.length || !window.confirm(fr ? `Appliquer ${changed.length} tarifs de gros ?` : `Apply ${changed.length} wholesale prices?`)) return;
    setBusy(true); setMessage("");
    const response = await fetch("/api/admin/product-prices/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prices: changed.map((row) => ({ variantId: row.variantId, ...(row.packagingId ? { packagingId: row.packagingId } : {}), amount: values[row.id], minimumQuantity: row.minimumQuantity })) }) });
    const data = await response.json(); setBusy(false);
    if (!response.ok) { setMessage(data.error ?? (fr ? "Échec de la mise à jour groupée." : "Bulk update failed.")); return; }
    setSelected([]); setMessage(fr ? `${data.updated} tarifs mis à jour.` : `${data.updated} prices updated.`); router.refresh();
  }
  return <>
    <div className="pricing-toolbar"><p className="muted">{rows.length} {fr ? "unités de vente" : "selling units"}</p><div>{canEdit && <label className="pricing-import">{fr ? "Importer CSV" : "Import CSV"}<input type="file" accept=".csv,text/csv" onChange={(event) => { void importCsv(event.target.files?.[0]); event.target.value = ""; }}/></label>}<button type="button" className="button secondary" onClick={exportCsv}>{fr ? "Exporter CSV" : "Export CSV"}</button>{canEdit && <button type="button" className="button" onClick={bulkSave} disabled={busy || !changed.length}>{fr ? `Enregistrer la sélection${changed.length ? ` (${changed.length})` : ""}` : `Save selected${changed.length ? ` (${changed.length})` : ""}`}</button>}</div></div>
    {message && <p role="status" className="pricing-message">{message}</p>}
    {!rows.length && <p className="panel">{fr ? "Aucun produit ne correspond aux filtres." : "No products match these filters."}</p>}
    <div className="pricing-cards">{rows.map((row) => {
      const costNumber = Number(row.cost), priceNumber = Number(row.price);
      return <article className="pricing-card" key={row.id}>
        <header>{row.image ? <Image src={row.image} alt={row.imageAlt} width={56} height={56} unoptimized /> : <span className="pricing-image-placeholder" aria-hidden="true">ODEM</span>}<div className="pricing-product-name"><strong>{row.name}</strong><small>{row.sku} · {row.category}{row.brand !== "—" ? ` · ${row.brand}` : ""}</small></div>{canEdit && <button type="button" className="button secondary" onClick={() => { setEditing(row); setMinimum(row.minimumQuantity); setCostValue(row.cost); }} aria-label={`${fr ? "Modifier le tarif de" : "Edit price for"} ${row.name}`}>{fr ? "Modifier" : "Edit"}</button>}</header>
        <div className="pricing-card-data"><div><small>{fr ? "Conditionnement" : "Package"}</small><strong>{row.unit} · {row.factor} {fr ? "unités" : "units"}</strong><small>{fr ? "Commande minimale" : "Minimum order"}: {row.minimumQuantity} {row.unit}</small></div><div><small>{fr ? "Prix de gros" : "Wholesale price"}</small><strong>{row.price ? `${money(priceNumber)} / ${row.unit}` : <span className="pricing-missing">{fr ? "À configurer" : "Not configured"}</span>}</strong>{!row.price && row.estimate && <small>{fr ? "Référence estimative à valider" : "Sample estimate pending approval"}: {money(row.estimate.amount)} · <a href={row.estimate.url} target="_blank" rel="noreferrer">{row.estimate.label}</a></small>}{row.updatedAt && <small>{fr ? "Mis à jour" : "Updated"}: {new Intl.DateTimeFormat(fr ? "fr-CM" : "en-GB", { dateStyle: "medium" }).format(new Date(row.updatedAt))}{row.priceReason ? ` · ${row.priceReason}` : ""}</small>}</div>
          {canViewCosts && row.cost && <div><small>{fr ? "Coût d’achat" : "Purchase cost"}</small><strong>{money(costNumber)} / {row.unit}</strong>{row.price && <small>{fr ? "Marge brute" : "Gross margin"}: {money(priceNumber - costNumber)} · {((priceNumber - costNumber) / Math.max(priceNumber, 1) * 100).toFixed(1)}%</small>}</div>}
        </div>
        <div className="pricing-inline"><label><span>{fr ? "Prix de gros" : "Wholesale price"} (XAF)</span><input inputMode="decimal" aria-label={`${fr ? "Prix de gros" : "Wholesale price"} ${row.name}`} disabled={!canEdit} placeholder={fr ? "À configurer" : "Not configured"} value={values[row.id] ?? ""} onChange={(event) => setValues((current) => ({ ...current, [row.id]: event.target.value }))}/></label>{canEdit && <label className="pricing-select"><input type="checkbox" checked={selected.includes(row.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, row.id] : current.filter((id) => id !== row.id))}/><span>{fr ? "Inclure dans l’enregistrement groupé" : "Include in bulk save"}</span></label>}{selected.includes(row.id) && values[row.id] !== row.price && /^\d+(?:\.\d{1,2})?$/.test(values[row.id] ?? "") && <small className="pricing-delta">{row.price ? `${money(Number(row.price))} → ` : `${fr ? "Nouveau" : "New"} → `}{money(Number(values[row.id]))} {row.price ? `(${Number(values[row.id]) >= Number(row.price) ? "+" : ""}${money(Number(values[row.id]) - Number(row.price))})` : ""}</small>}</div>
        {row.history.length > 0 && <details className="pricing-history"><summary>{fr ? "Historique des tarifs" : "Price history"} · {row.history.length}</summary>{row.history.map((entry, index) => <p key={`${entry.date}-${index}`}><strong>{entry.previous ? `${money(Number(entry.previous))} → ` : `${fr ? "Initial" : "Initial"} · `}{money(Number(entry.amount))}</strong><small>{new Intl.DateTimeFormat(fr ? "fr-CM" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.date))}{entry.reason ? ` · ${entry.reason}` : ""}</small></p>)}</details>}
      </article>;
    })}</div>
    {editing && <dialog open className="pricing-edit-dialog" aria-labelledby="pricing-edit-title"><form onSubmit={savePrice}><header><h2 id="pricing-edit-title">{fr ? "Modifier le prix de gros" : "Edit wholesale price"}</h2><button type="button" className="button secondary" onClick={() => setEditing(null)}>{fr ? "Fermer" : "Close"}</button></header><p><strong>{editing.name}</strong><br/>{editing.unit} · {editing.factor} {fr ? "unités par emballage" : "units per package"}</p><label>{fr ? "Prix de gros par emballage (XAF)" : "Wholesale price per package (XAF)"}<input name="amount" type="number" min="0" step="0.01" required defaultValue={values[editing.id]}/></label><label>{fr ? "Quantité minimale" : "Minimum order quantity"}<input type="number" min="0.0001" step="0.0001" required value={minimum} onChange={(event) => setMinimum(event.target.value)}/></label>{canEditCosts && <label>{fr ? "Coût d’achat par emballage (XAF)" : "Purchase cost per package (XAF)"}<input type="number" min="0" step="0.01" value={costValue} onChange={(event) => setCostValue(event.target.value)}/><small>{fr ? "Le coût est enregistré séparément avec les permissions appropriées." : "Cost is stored separately under the appropriate permission."}</small></label>}<label>{fr ? "Motif du changement" : "Reason for change"}<textarea maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)}/></label><button className="button" disabled={busy}>{busy ? (fr ? "Enregistrement…" : "Saving…") : (fr ? "Enregistrer le prix" : "Save price")}</button></form></dialog>}
  </>;
}
