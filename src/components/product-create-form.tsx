"use client";
import { useState } from "react";

type Option = { id: string; nameEn: string; code?: string };
export function ProductCreateForm({ categories, units }: { categories: Option[]; units: Option[] }) {
  const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; setBusy(true); setMessage("");
    const data = Object.fromEntries(new FormData(form));
    const response = await fetch("/api/admin/products", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nameEn:data.nameEn, nameFr:data.nameFr, categoryId:data.categoryId, status:"DRAFT", variants:[{ nameEn:data.variantNameEn, sku:data.sku, barcode:data.barcode, baseUnitCode:data.baseUnitCode, minimumStock:data.minimumStock || "0", trackBatch:data.trackBatch === "on", trackExpiry:data.trackExpiry === "on", isDefault:true }] }) });
    const result = await response.json(); setBusy(false);
    if (response.ok) { form.reset(); setMessage("Draft product created."); window.location.reload(); }
    else setMessage(result.error || "Could not create product.");
  }
  return <form className="panel" onSubmit={submit}><h2>Create draft product</h2><div className="grid">
    <label>Product name (English)<input name="nameEn" required maxLength={160}/></label><label>Product name (French)<input name="nameFr" maxLength={160}/></label>
    <label>Category<select name="categoryId" required defaultValue=""><option value="" disabled>Select category</option>{categories.map(x=><option key={x.id} value={x.id}>{x.nameEn}</option>)}</select></label>
    <label>Base unit<select name="baseUnitCode" required defaultValue=""><option value="" disabled>Select unit</option>{units.map(x=><option key={x.id} value={x.code}>{x.nameEn}</option>)}</select></label>
    <label>Variant name<input name="variantNameEn" maxLength={100}/></label>
    <label>SKU<input name="sku" maxLength={80}/></label><label>Barcode<input name="barcode" maxLength={80}/></label><label>Minimum stock<input name="minimumStock" inputMode="decimal" defaultValue="0"/></label>
    <label><input type="checkbox" name="trackBatch"/> Track batches</label><label><input type="checkbox" name="trackExpiry"/> Track expiry</label></div><p><button disabled={busy}>{busy?"Saving…":"Save draft"}</button> <span role="status">{message}</span></p></form>;
}
