"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { ProductBarcodeInput } from "@/components/product-mobile-inputs";

export type ProductPackagingRow = { id: string; nameEn: string; nameFr: string; unitCode: string; factor: string; barcode: string | null; active: boolean };
type Unit = { code: string; nameEn: string; nameFr: string };

export function ProductPackagingForm({ locale, variantId, units, item }: { locale: string; variantId: string; units: Unit[]; item?: ProductPackagingRow }) {
  const router = useRouter();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean }>();
  const fr = locale === "fr";
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    pending.current = true;
    setBusy(true);
    setNotice(undefined);
    try {
      const response = await fetch("/api/admin/product-packaging/" + (item?.id ?? variantId), {
        method: item ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(data),
          unitsPerPackage: String(data.get("unitsPerPackage")).replace(",", "."),
          active: item ? data.has("active") : undefined,
        }),
      });
      if (!response.ok) throw new Error((await response.json()).error ?? "Packaging request failed.");
      if (!item) form.reset();
      setNotice({ text: fr ? "Conditionnement enregistré." : "Packaging saved.", error: false });
      router.refresh();
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : (fr ? "Enregistrement impossible." : "Could not save."), error: true });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <details className="employee-record-card">
    <summary>{item ? (fr ? item.nameFr : item.nameEn) + " · " + item.factor : fr ? "Ajouter un conditionnement" : "Add packaging"}</summary>
    <form onSubmit={save} className="form">
      <div className="form-row">
        <label>{fr ? "Nom anglais" : "English name"}<input name="nameEn" defaultValue={item?.nameEn} maxLength={120} required /></label>
        <label>{fr ? "Nom français" : "French name"}<input name="nameFr" defaultValue={item?.nameFr} maxLength={120} required /></label>
        <label>{fr ? "Unité" : "Unit"}<select name="unitCode" defaultValue={item?.unitCode ?? ""} required>
          <option value="">{fr ? "Sélectionner" : "Select"}</option>{units.map((unit) => <option key={unit.code} value={unit.code}>{fr ? unit.nameFr : unit.nameEn}</option>)}
        </select></label>
        <label>{fr ? "Unités par colis" : "Units per package"}<input name="unitsPerPackage" defaultValue={item?.factor ?? "1"} inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,4})?" required /></label>
        <ProductBarcodeInput locale={locale} defaultValue={item?.barcode ?? ""} maxLength={80} />
        {item && <label><input type="checkbox" name="active" defaultChecked={item.active} />{fr ? "Actif" : "Active"}</label>}
      </div>
      <button type="submit" disabled={busy}>{fr ? "Enregistrer" : "Save"}</button>
      {notice && <p role={notice.error ? "alert" : "status"}>{notice.text}</p>}
    </form>
  </details>;
}
