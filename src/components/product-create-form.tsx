"use client";

import { ProductBarcodeInput, ProductImageInput } from "@/components/product-mobile-inputs";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Option = { id: string; nameEn: string; nameFr?: string; code?: string };

export function ProductCreateForm({ categories, units, locale }: { categories: Option[]; units: Option[]; locale: string }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const fr = locale === "fr";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const files = formData.getAll("images").filter((entry): entry is File => entry instanceof File && entry.size > 0);
    setBusy(true);
    setMessage("");
    const response = await fetch("/api/admin/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nameEn: formData.get("nameEn"),
        nameFr: formData.get("nameFr"),
        descriptionEn: formData.get("descriptionEn"),
        descriptionFr: formData.get("descriptionFr"),
        internalNotes: formData.get("internalNotes"),
        categoryId: formData.get("categoryId"),
        status: "DRAFT",
        variants: [{
          nameEn: formData.get("variantNameEn"),
          sku: formData.get("sku"),
          barcode: formData.get("barcode"),
          baseUnitCode: formData.get("baseUnitCode"),
          minimumStock: formData.get("minimumStock") || "0",
          trackBatch: formData.get("trackBatch") === "on",
          trackExpiry: formData.get("trackExpiry") === "on",
          isDefault: true,
        }],
      }),
    });
    const product = await response.json();
    if (!response.ok) {
      setBusy(false);
      setMessage(product.error || (fr ? "Impossible de créer le produit." : "Could not create product."));
      return;
    }

    if (files.length) {
      const uploadData = new FormData();
      files.forEach((file) => uploadData.append("files", file));
      const upload = await fetch("/api/admin/products/" + product.id + "/images", { method: "POST", body: uploadData });
      const result = await upload.json();
      if (!upload.ok) {
        form.reset();
        setBusy(false);
        setMessage((fr ? "Brouillon créé, mais le chargement des images a échoué : " : "Draft created, but image upload failed: ") + (result.error || "Unknown error"));
        router.refresh();
        return;
      }
    }
    form.reset();
    setBusy(false);
    setMessage(fr ? "Brouillon de produit créé." : "Draft product created.");
    router.refresh();
  }

  return <form className="panel product-create-form" onSubmit={submit}>
    <h2>{fr ? "Créer un brouillon de produit" : "Create draft product"}</h2>
    <div className="grid">
      <label>{fr ? "Nom du produit (anglais)" : "Product name (English)"}<input name="nameEn" required maxLength={160} /></label>
      <label>{fr ? "Nom du produit (français)" : "Product name (French)"}<input name="nameFr" maxLength={160} /></label>
      <label>{fr ? "Catégorie" : "Category"}<select name="categoryId" required defaultValue=""><option value="" disabled>{fr ? "Choisir une catégorie" : "Select category"}</option>{categories.map((item) => <option key={item.id} value={item.id}>{fr ? (item.nameFr ?? item.nameEn) : item.nameEn}</option>)}</select></label>
      <label>{fr ? "Unité de base" : "Base unit"}<select name="baseUnitCode" required defaultValue=""><option value="" disabled>{fr ? "Choisir une unité" : "Select unit"}</option>{units.map((item) => <option key={item.id} value={item.code}>{fr ? (item.nameFr ?? item.nameEn) : item.nameEn}</option>)}</select></label>
      <label>{fr ? "Nom de la variante" : "Variant name"}<input name="variantNameEn" maxLength={100} /></label>
      <label>SKU<input name="sku" maxLength={80} /></label>
      <ProductBarcodeInput locale={locale} maxLength={80} />
      <label>{fr ? "Stock minimum" : "Minimum stock"}<input name="minimumStock" inputMode="decimal" defaultValue="0" /></label>
      <label>{fr ? "Description (anglais)" : "Description (English)"}<small className="muted">{fr ? "Précisez le type de produit, le format, le contenu du paquet et les détails confirmés." : "Include the product type, pack format, pack contents and confirmed specifications."}</small><textarea name="descriptionEn" rows={4} maxLength={5000} /></label>
      <label>{fr ? "Description (français)" : "Description (French)"}<small className="muted">{fr ? "Ajoutez les mêmes caractéristiques en français. Évitez les détails non vérifiés." : "Add the same product details in French. Avoid unverified specifications."}</small><textarea name="descriptionFr" rows={4} maxLength={5000} /></label>
      <label>{fr ? "Notes internes" : "Internal notes"}<textarea name="internalNotes" rows={3} maxLength={5000} /></label>
      <label className="product-create-check"><input type="checkbox" name="trackBatch" />{fr ? "Suivre les lots" : "Track batches"}</label>
      <label className="product-create-check"><input type="checkbox" name="trackExpiry" />{fr ? "Suivre les dates d’expiration" : "Track expiry dates"}</label>
      <ProductImageInput locale={locale} name="images" />
    </div>
    <p className="muted">{fr ? "Jusqu’à 5 images JPEG, PNG ou WebP, 4 Mo au total par envoi." : "Up to 5 JPEG, PNG or WebP images, 4 MB total per upload."}</p>
    <p><button disabled={busy}>{busy ? (fr ? "Enregistrement…" : "Saving…") : (fr ? "Enregistrer le brouillon" : "Save draft")}</button> <span role="status">{message}</span></p>
  </form>;
}
