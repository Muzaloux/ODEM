"use client";

import { ProductBarcodeInput, ProductImageInput } from "@/components/product-mobile-inputs";

import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { productImageSrc } from "@/lib/product-image";

type Choice = { id: string; nameEn: string; nameFr: string };
type UnitChoice = Choice & { code: string };
type ProductImageRow = { id: string; storageKey: string; altTextEn: string | null; altTextFr: string | null; mimeType: string; isPrimary: boolean };
type VariantPrice = { id: string; type: string; amount: string; currency: string; minimumQuantity: string; expiresAt: string | null };
type VariantData = { id: string; nameEn: string | null; nameFr: string | null; sku: string | null; barcode: string | null; baseUnitCode: string; countable: boolean; trackBatch: boolean; trackExpiry: boolean; minimumStock: string; minimumSellingQuantity: string; active: boolean; prices: VariantPrice[] };
type ProductData = {
  id: string;
  nameEn: string;
  nameFr: string | null;
  slug: string;
  descriptionEn: string | null;
  descriptionFr: string | null;
  internalNotes: string | null;
  categoryId: string;
  brandId: string | null;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  publication: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  publiclyVisible: boolean;
  publicPriceEnabled: boolean;
  publicAvailabilityEnabled: boolean;
  countryOfOrigin: string | null;
  taxClassification: string | null;
  weightKg: string | null;
  lengthCm: string | null;
  widthCm: string | null;
  heightCm: string | null;
  images: ProductImageRow[];
  variants: VariantData[];
};

export function ProductEditForm({ product, categories, brands, units, locale, canPublish, canArchive, canManagePricing, canManageCosts }: {
  product: ProductData;
  categories: Choice[];
  brands: Choice[];
  units: UnitChoice[];
  locale: string;
  canPublish: boolean;
  canArchive: boolean;
  canManagePricing: boolean;
  canManageCosts: boolean;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const fr = locale === "fr";

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const optionalDecimal = (value: FormDataEntryValue | undefined) => value ? String(value) : null;
    const payload: Record<string, unknown> = {
      nameEn: values.nameEn,
      nameFr: values.nameFr,
      slug: values.slug,
      descriptionEn: values.descriptionEn,
      descriptionFr: values.descriptionFr,
      internalNotes: values.internalNotes,
      categoryId: values.categoryId,
      brandId: values.brandId || null,
      countryOfOrigin: values.countryOfOrigin,
      taxClassification: values.taxClassification,
      weightKg: optionalDecimal(values.weightKg),
      lengthCm: optionalDecimal(values.lengthCm),
      widthCm: optionalDecimal(values.widthCm),
      heightCm: optionalDecimal(values.heightCm),
    };
    if (values.status) payload.status = values.status;
    if (canPublish) {
      payload.publication = values.publication;
      payload.publiclyVisible = values.publiclyVisible === "on";
      payload.publicPriceEnabled = values.publicPriceEnabled === "on";
      payload.publicAvailabilityEnabled = values.publicAvailabilityEnabled === "on";
    }
    setBusy(true);
    setMessage("");
    const response = await fetch("/api/admin/products/" + product.id, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await response.json();
    setBusy(false);
    if (!response.ok) {
      setMessage(body.error ?? (fr ? "Impossible d’enregistrer le produit." : "Could not save product."));
      return;
    }
    setMessage(fr ? "Produit enregistré." : "Product saved.");
    router.refresh();
  }

  async function uploadImages(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const files = formData.getAll("files").filter((entry): entry is File => entry instanceof File && entry.size > 0);
    if (!files.length) {
      setMessage(fr ? "Choisissez au moins une image." : "Choose at least one image.");
      return;
    }
    setBusy(true);
    const upload = new FormData();
    files.forEach((file) => upload.append("files", file));
    const response = await fetch("/api/admin/products/" + product.id + "/images", { method: "POST", body: upload });
    const body = await response.json();
    setBusy(false);
    if (!response.ok) {
      setMessage(body.error ?? (fr ? "Impossible de charger les images." : "Could not upload images."));
      return;
    }
    form.reset();
    setMessage(fr ? "Images chargées." : "Images uploaded.");
    router.refresh();
  }

  async function removeImage(image: ProductImageRow) {
    if (!window.confirm(fr ? "Supprimer cette image du produit ?" : "Remove this image from the product?")) return;
    const response = await fetch("/api/admin/products/" + product.id + "/images/" + image.id, { method: "DELETE" });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error ?? (fr ? "Impossible de supprimer l’image." : "Could not remove image."));
      return;
    }
    setMessage(fr ? "Image supprimée." : "Image removed.");
    router.refresh();
  }

  async function archiveProduct() {
    if (!window.confirm(fr ? "Archiver ce produit ? Les mouvements historiques seront conservés." : "Archive this product? Historical stock movements will be retained.")) return;
    setBusy(true);
    const response = await fetch("/api/admin/products/" + product.id, { method: "DELETE" });
    const body = await response.json();
    setBusy(false);
    if (!response.ok) {
      setMessage(body.error ?? (fr ? "Impossible d’archiver le produit." : "Could not archive product."));
      return;
    }
    router.push("/" + locale + "/admin/products");
    router.refresh();
  }

  async function saveVariant(event: React.FormEvent<HTMLFormElement>, variantId: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const response = await fetch("/api/admin/products/" + product.id + "/variants/" + variantId, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        nameEn: values.nameEn || null,
        nameFr: values.nameFr || null,
        sku: values.sku || null,
        barcode: values.barcode || null,
        baseUnitCode: values.baseUnitCode,
        countable: values.countable === "on",
        trackBatch: values.trackBatch === "on",
        trackExpiry: values.trackExpiry === "on",
        minimumStock: values.minimumStock,
        minimumSellingQuantity: values.minimumSellingQuantity,
        active: values.active === "on",
      }),
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error ?? (fr ? "Impossible d’enregistrer la variante." : "Could not save variant."));
      return;
    }
    setMessage(fr ? "Variante enregistrée." : "Variant saved.");
    router.refresh();
  }

  async function addVariant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const response = await fetch("/api/admin/products/" + product.id + "/variants", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        nameEn: values.nameEn || undefined,
        nameFr: values.nameFr || undefined,
        sku: values.sku || undefined,
        barcode: values.barcode || undefined,
        baseUnitCode: values.baseUnitCode,
        countable: values.countable === "on",
        trackBatch: values.trackBatch === "on",
        trackExpiry: values.trackExpiry === "on",
        minimumStock: values.minimumStock || "0",
        minimumSellingQuantity: values.minimumSellingQuantity || "1",
        isDefault: false,
      }),
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error ?? (fr ? "Impossible d’ajouter la variante." : "Could not add variant."));
      return;
    }
    form.reset();
    setMessage(fr ? "Variante ajoutée." : "Variant added.");
    router.refresh();
  }

  async function addPrice(event: React.FormEvent<HTMLFormElement>, variantId: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const response = await fetch("/api/admin/product-prices", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        variantId,
        type: values.type,
        amount: values.amount,
        minimumQuantity: values.minimumQuantity || "1",
        expiresAt: values.expiresAt || undefined,
        reason: values.reason,
      }),
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error ?? (fr ? "Impossible d’enregistrer le prix." : "Could not save price."));
      return;
    }
    form.reset();
    setMessage(fr ? "Nouveau prix enregistré." : "New price saved.");
    router.refresh();
  }

  return <div className="product-editor">
    <form id="product-editor" className="panel product-editor-form" onSubmit={save}>
      <h2>{fr ? "Informations du produit" : "Product details"}</h2>
      <div className="grid">
        <label>{fr ? "Nom anglais" : "English name"}<input name="nameEn" required maxLength={180} defaultValue={product.nameEn} /></label>
        <label>{fr ? "Nom français" : "French name"}<input name="nameFr" maxLength={180} defaultValue={product.nameFr ?? ""} /></label>
        <label>Slug<input name="slug" maxLength={200} defaultValue={product.slug} /></label>
        <label>{fr ? "Catégorie" : "Category"}<select name="categoryId" required defaultValue={product.categoryId}>{categories.map((item) => <option key={item.id} value={item.id}>{fr ? item.nameFr : item.nameEn}</option>)}</select></label>
        <label>{fr ? "Marque" : "Brand"}<select name="brandId" defaultValue={product.brandId ?? ""}><option value="">{fr ? "Aucune marque" : "No brand"}</option>{brands.map((item) => <option key={item.id} value={item.id}>{item.nameEn}</option>)}</select></label>
        {product.status === "ARCHIVED"
          ? <p className="muted">{fr ? "Produit archivé" : "Archived product"}</p>
          : <label>{fr ? "Statut interne" : "Internal status"}<select name="status" defaultValue={product.status}><option value="DRAFT">{fr ? "Brouillon" : "Draft"}</option><option value="ACTIVE">{fr ? "Actif" : "Active"}</option></select></label>}
        <label>{fr ? "Origine" : "Country of origin"}<input name="countryOfOrigin" maxLength={100} defaultValue={product.countryOfOrigin ?? ""} /></label>
        <label>{fr ? "Classification fiscale" : "Tax classification"}<input name="taxClassification" maxLength={100} defaultValue={product.taxClassification ?? ""} /></label>
        <label>{fr ? "Poids (kg)" : "Weight (kg)"}<input name="weightKg" inputMode="decimal" defaultValue={product.weightKg ?? ""} /></label>
        <label>{fr ? "Longueur (cm)" : "Length (cm)"}<input name="lengthCm" inputMode="decimal" defaultValue={product.lengthCm ?? ""} /></label>
        <label>{fr ? "Largeur (cm)" : "Width (cm)"}<input name="widthCm" inputMode="decimal" defaultValue={product.widthCm ?? ""} /></label>
        <label>{fr ? "Hauteur (cm)" : "Height (cm)"}<input name="heightCm" inputMode="decimal" defaultValue={product.heightCm ?? ""} /></label>
        <label>{fr ? "Description anglaise" : "English description"}<textarea name="descriptionEn" rows={4} maxLength={5000} defaultValue={product.descriptionEn ?? ""} /></label>
        <label>{fr ? "Description française" : "French description"}<textarea name="descriptionFr" rows={4} maxLength={5000} defaultValue={product.descriptionFr ?? ""} /></label>
        <label>{fr ? "Notes internes" : "Internal notes"}<textarea name="internalNotes" rows={3} maxLength={5000} defaultValue={product.internalNotes ?? ""} /></label>
      </div>
      {canPublish && <fieldset className="product-publishing-options">
        <legend>{fr ? "Publication sur le site" : "Website publication"}</legend>
        <label>{fr ? "Publication" : "Publication"}<select name="publication" defaultValue={product.publication}><option value="DRAFT">{fr ? "Brouillon" : "Draft"}</option><option value="PUBLISHED">{fr ? "Publié" : "Published"}</option><option value="ARCHIVED">{fr ? "Archivé" : "Archived"}</option></select></label>
        <label className="product-editor-check"><input name="publiclyVisible" type="checkbox" defaultChecked={product.publiclyVisible} />{fr ? "Visible dans le catalogue public" : "Visible in public catalogue"}</label>
        <label className="product-editor-check"><input name="publicPriceEnabled" type="checkbox" defaultChecked={product.publicPriceEnabled} />{fr ? "Afficher le prix public" : "Show public price"}</label>
        <label className="product-editor-check"><input name="publicAvailabilityEnabled" type="checkbox" defaultChecked={product.publicAvailabilityEnabled} />{fr ? "Afficher la disponibilité" : "Show availability"}</label>
      </fieldset>}
      <button className="button" disabled={busy}>{busy ? (fr ? "Enregistrement…" : "Saving…") : (fr ? "Enregistrer le produit" : "Save product")}</button>
      {canArchive && product.status !== "ARCHIVED" && <button type="button" className="button user-action-delete" onClick={() => void archiveProduct()} disabled={busy}>{fr ? "Archiver le produit" : "Archive product"}</button>}
    </form>

    <section id="product-variants" className="panel product-variants-panel">
      <h2>{fr ? "Variantes et unités" : "Variants and units"}</h2>
      {product.variants.map((variant) => <form className="product-variant-editor" key={variant.id} onSubmit={(event) => void saveVariant(event, variant.id)}>
        <strong>{variant.sku || (fr ? "Variante sans SKU" : "Variant without SKU")}</strong>
        <div className="grid">
          <label>{fr ? "Nom anglais" : "English name"}<input name="nameEn" maxLength={100} defaultValue={variant.nameEn ?? ""} /></label>
          <label>{fr ? "Nom français" : "French name"}<input name="nameFr" maxLength={100} defaultValue={variant.nameFr ?? ""} /></label>
          <label>SKU<input name="sku" maxLength={100} defaultValue={variant.sku ?? ""} /></label>
          <ProductBarcodeInput locale={locale} maxLength={100} defaultValue={variant.barcode ?? ""} />
          <label>{fr ? "Unité de base" : "Base unit"}<select name="baseUnitCode" defaultValue={variant.baseUnitCode}>{units.map((unit) => <option key={unit.id} value={unit.code}>{fr ? unit.nameFr : unit.nameEn}</option>)}</select></label>
          <label>{fr ? "Stock minimum" : "Minimum stock"}<input name="minimumStock" inputMode="decimal" defaultValue={variant.minimumStock} /></label>
          <label>{fr ? "Quantité minimale de vente" : "Minimum selling quantity"}<input name="minimumSellingQuantity" inputMode="decimal" defaultValue={variant.minimumSellingQuantity} /></label>
          <label className="product-editor-check"><input name="countable" type="checkbox" defaultChecked={variant.countable} />{fr ? "Comptabilisable" : "Countable"}</label>
          <label className="product-editor-check"><input name="trackBatch" type="checkbox" defaultChecked={variant.trackBatch} />{fr ? "Suivre les lots" : "Track batches"}</label>
          <label className="product-editor-check"><input name="trackExpiry" type="checkbox" defaultChecked={variant.trackExpiry} />{fr ? "Suivre l’expiration" : "Track expiry"}</label>
          <label className="product-editor-check"><input name="active" type="checkbox" defaultChecked={variant.active} />{fr ? "Variante active" : "Variant active"}</label>
        </div>
        <button className="button">{fr ? "Enregistrer la variante" : "Save variant"}</button>
      </form>)}
      {canManagePricing && <div id="product-pricing" />}
      {canManagePricing && product.variants.map((variant) => <section className="variant-pricing" key={variant.id}>
        <h3>{fr ? "Tarifs" : "Pricing"} · {variant.sku || variant.nameEn || product.nameEn}</h3>
        {variant.prices.length > 0
          ? <ul>{variant.prices.map((price) => <li key={price.id}>{price.type.replaceAll("_", " ")} · {price.amount} {price.currency} / {price.minimumQuantity}{price.expiresAt ? " · " + (fr ? "Expire le " : "Expires ") + new Date(price.expiresAt).toLocaleDateString(locale) : ""}</li>)}</ul>
          : <p className="muted">{fr ? "Aucun tarif actif." : "No active price."}</p>}
        <form className="price-editor-form" onSubmit={(event) => void addPrice(event, variant.id)}>
          <label>{fr ? "Type de tarif" : "Price type"}<select name="type" defaultValue="RETAIL"><option value="RETAIL">{fr ? "Détail" : "Retail"}</option><option value="WHOLESALE">{fr ? "Gros" : "Wholesale"}</option><option value="DISTRIBUTOR">{fr ? "Distributeur" : "Distributor"}</option><option value="PROMOTIONAL">{fr ? "Promotionnel" : "Promotional"}</option>{canManageCosts && <option value="PURCHASE_COST">{fr ? "Coût d’achat" : "Purchase cost"}</option>}</select></label>
          <label>{fr ? "Montant" : "Amount"}<input name="amount" required inputMode="decimal" /></label>
          <label>{fr ? "Quantité minimale" : "Minimum quantity"}<input name="minimumQuantity" defaultValue="1" required inputMode="decimal" /></label>
          <label>{fr ? "Date d’expiration (facultatif)" : "Expiry date (optional)"}<input name="expiresAt" type="date" /></label>
          <label>{fr ? "Motif du changement" : "Reason for change"}<input name="reason" required minLength={5} maxLength={500} /></label>
          <button className="button">{fr ? "Enregistrer le tarif" : "Save price"}</button>
        </form>
      </section>)}
      <details className="product-add-variant">
        <summary className="button">{fr ? "Ajouter une variante" : "Add variant"}</summary>
        <form className="product-variant-editor" onSubmit={addVariant}>
          <div className="grid">
            <label>{fr ? "Nom anglais" : "English name"}<input name="nameEn" maxLength={100} /></label>
            <label>{fr ? "Nom français" : "French name"}<input name="nameFr" maxLength={100} /></label>
            <label>SKU<input name="sku" maxLength={100} /></label>
            <ProductBarcodeInput locale={locale} maxLength={100} />
            <label>{fr ? "Unité de base" : "Base unit"}<select name="baseUnitCode" required defaultValue=""><option value="" disabled>{fr ? "Choisir une unité" : "Choose a unit"}</option>{units.map((unit) => <option key={unit.id} value={unit.code}>{fr ? unit.nameFr : unit.nameEn}</option>)}</select></label>
            <label>{fr ? "Stock minimum" : "Minimum stock"}<input name="minimumStock" inputMode="decimal" defaultValue="0" /></label>
            <label>{fr ? "Quantité minimale de vente" : "Minimum selling quantity"}<input name="minimumSellingQuantity" inputMode="decimal" defaultValue="1" /></label>
            <label className="product-editor-check"><input name="countable" type="checkbox" defaultChecked />{fr ? "Comptabilisable" : "Countable"}</label>
            <label className="product-editor-check"><input name="trackBatch" type="checkbox" />{fr ? "Suivre les lots" : "Track batches"}</label>
            <label className="product-editor-check"><input name="trackExpiry" type="checkbox" />{fr ? "Suivre l’expiration" : "Track expiry"}</label>
          </div>
          <button className="button">{fr ? "Créer la variante" : "Create variant"}</button>
        </form>
      </details>
    </section>

    <section id="product-images" className="panel product-images-panel">
      <h2>{fr ? "Images du produit" : "Product images"}</h2>
      {product.images.length > 0 && <div className="product-image-list">
        {product.images.map((image) => <article className="product-image-row" key={image.id}>
          <Image src={productImageSrc(image.storageKey)} alt={fr ? image.altTextFr ?? product.nameFr ?? product.nameEn : image.altTextEn ?? product.nameEn} width={110} height={90} unoptimized />
          <span>{image.isPrimary ? (fr ? "Image principale" : "Primary image") : image.mimeType}</span>
          <button type="button" className="button user-action-delete" onClick={() => void removeImage(image)}>{fr ? "Supprimer" : "Remove"}</button>
        </article>)}
      </div>}
      <form className="product-image-upload" onSubmit={uploadImages}>
        <ProductImageInput locale={locale} name="files" />
        <p className="muted">{fr ? "Jusqu’à 5 images JPEG, PNG ou WebP, 4 Mo au total par envoi." : "Up to 5 JPEG, PNG or WebP images, 4 MB total per upload."}</p>
        <button className="button" disabled={busy}>{fr ? "Charger les images" : "Upload images"}</button>
      </form>
    </section>
    {message && <p role="status" className="panel">{message}</p>}
  </div>;
}
