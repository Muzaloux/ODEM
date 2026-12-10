"use client";

import { ProductBarcodeInput, ProductImageInput } from "@/components/product-mobile-inputs";

import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { productImageSrc } from "@/lib/product-image";

type Choice = { id: string; nameEn: string; nameFr: string };
type UnitChoice = Choice & { code: string };
type ProductImageRow = { id: string; storageKey: string; altTextEn: string | null; altTextFr: string | null; mimeType: string; isPrimary: boolean; imageType: string; packagingId: string | null; sourceUrl: string | null; reuseStatus: string; sortOrder: number };
type VariantData = { id: string; nameEn: string | null; nameFr: string | null; sku: string | null; barcode: string | null; baseUnitCode: string; countable: boolean; trackBatch: boolean; trackExpiry: boolean; minimumStock: string; minimumSellingQuantity: string; active: boolean; packagings: { id: string; nameEn: string; nameFr: string; unitsPerPackage: string }[] };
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

export function ProductEditForm({ product, categories, brands, units, locale, canPublish, canArchive }: {
  product: ProductData;
  categories: Choice[];
  brands: Choice[];
  units: UnitChoice[];
  locale: string;
  canPublish: boolean;
  canArchive: boolean;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const fr = locale === "fr";
  const previewImage = product.images.find((image) => image.imageType === "PRIMARY_WHOLESALE") ?? product.images.find((image) => image.isPrimary) ?? product.images[0];
  const previewPackaging = product.variants.find((variant) => variant.active)?.packagings[0];
  const previewBrand = brands.find((brand) => brand.id === product.brandId)?.nameEn;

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
    upload.append("imageType", String(formData.get("imageType") || "INDIVIDUAL_PRODUCT"));
    upload.append("packagingId", String(formData.get("packagingId") || ""));
    upload.append("sourceUrl", String(formData.get("sourceUrl") || ""));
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

  async function saveImageMetadata(event: React.FormEvent<HTMLFormElement>, image: ProductImageRow) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const response = await fetch(`/api/admin/products/${product.id}/images/${image.id}`, {
      method: "PATCH", headers: { "content-type": "application/json" },
      body: JSON.stringify({ imageType: values.imageType, packagingId: values.packagingId, sourceUrl: values.sourceUrl, reuseStatus: values.reuseStatus, sortOrder: Number(values.sortOrder), isPrimary: values.isPrimary === "on" }),
    });
    const body = await response.json();
    if (!response.ok) { setMessage(body.error ?? (fr ? "Impossible de mettre à jour l’image." : "Could not update image.")); return; }
    setMessage(fr ? "Image mise à jour." : "Image updated.");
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
        <label>{fr ? "Description anglaise" : "English description"}<small className="muted">{fr ? "Précisez le type de produit, le format, le contenu du paquet et les caractéristiques confirmées." : "Include the product type, pack format, pack contents and confirmed specifications."}</small><textarea name="descriptionEn" rows={5} maxLength={5000} defaultValue={product.descriptionEn ?? ""} /></label>
        <label>{fr ? "Description française" : "French description"}<small className="muted">{fr ? "Ajoutez les mêmes caractéristiques en français. Évitez les détails non vérifiés." : "Add the same product details in French. Avoid unverified specifications."}</small><textarea name="descriptionFr" rows={5} maxLength={5000} defaultValue={product.descriptionFr ?? ""} /></label>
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
      <article className="product-image-card-preview">
        <strong>{fr ? "Aperçu de la fiche catalogue" : "Catalogue card preview"}</strong>
        <div>{previewImage ? <Image src={productImageSrc(previewImage.storageKey)} alt="" width={96} height={96} unoptimized /> : <span className="product-image-preview-empty">{fr ? "Image à ajouter" : "Add a product image"}</span>}
          <section><small>{previewBrand ?? (fr ? "Marque à confirmer" : "Brand to confirm")}</small><b>{fr ? product.nameFr || product.nameEn : product.nameEn}</b><span>{previewPackaging ? `${fr ? previewPackaging.nameFr : previewPackaging.nameEn} · ${previewPackaging.unitsPerPackage}` : (fr ? "Conditionnement à confirmer" : "Packaging to confirm")}</span><span>{fr ? "Prix de gros sur devis" : "Wholesale price in quotation"}</span></section>
        </div>
      </article>
      {product.images.length > 0 && <div className="product-image-list">
        {product.images.map((image) => <article className="product-image-row" key={image.id}>
          <Image src={productImageSrc(image.storageKey)} alt={fr ? image.altTextFr ?? product.nameFr ?? product.nameEn : image.altTextEn ?? product.nameEn} width={110} height={90} unoptimized />
          <form className="product-image-meta" onSubmit={(event) => void saveImageMetadata(event, image)}>
            <label>{fr ? "Type d’image" : "Image type"}<select name="imageType" defaultValue={image.imageType}><option value="PRIMARY_WHOLESALE">{fr ? "Principale de gros" : "Primary wholesale"}</option><option value="CARTON">{fr ? "Carton" : "Carton"}</option><option value="MULTIPACK">Multipack</option><option value="INDIVIDUAL_PRODUCT">{fr ? "Produit individuel" : "Individual product"}</option><option value="PACKAGING_DETAIL">{fr ? "Détail de l’emballage" : "Packaging detail"}</option></select></label>
            <label>{fr ? "Conditionnement associé" : "Associated package"}<select name="packagingId" defaultValue={image.packagingId ?? ""}><option value="">{fr ? "Image générale du produit" : "General product image"}</option>{product.variants.flatMap((variant) => variant.packagings.map((packaging) => <option key={packaging.id} value={packaging.id}>{fr ? packaging.nameFr : packaging.nameEn} · {packaging.unitsPerPackage}</option>))}</select></label>
            <label>{fr ? "Source" : "Source URL"}<input name="sourceUrl" type="url" defaultValue={image.sourceUrl ?? ""} placeholder="https://…" /></label>
            <label>{fr ? "Droits d’utilisation" : "Reuse permission"}<select name="reuseStatus" defaultValue={image.reuseStatus}><option value="UNVERIFIED">{fr ? "À vérifier" : "Unverified"}</option><option value="PERMITTED">{fr ? "Autorisé" : "Permitted"}</option><option value="PROHIBITED">{fr ? "Non autorisé" : "Prohibited"}</option></select></label>
            <label>{fr ? "Ordre" : "Gallery order"}<input name="sortOrder" type="number" min="0" max="10000" defaultValue={image.sortOrder} /></label>
            <label className="product-editor-check"><input name="isPrimary" type="checkbox" defaultChecked={image.isPrimary} />{fr ? "Image principale" : "Primary image"}</label>
            <button className="button">{fr ? "Enregistrer l’image" : "Save image settings"}</button>
          </form>
          <button type="button" className="button user-action-delete" onClick={() => void removeImage(image)}>{fr ? "Supprimer" : "Remove"}</button>
        </article>)}
      </div>}
      <form className="product-image-upload" onSubmit={uploadImages}>
        <label>{fr ? "Type d’image" : "Image type"}<select name="imageType"><option value="INDIVIDUAL_PRODUCT">{fr ? "Produit individuel" : "Individual product"}</option><option value="PRIMARY_WHOLESALE">{fr ? "Principale de gros" : "Primary wholesale"}</option><option value="CARTON">{fr ? "Carton" : "Carton"}</option><option value="MULTIPACK">Multipack</option><option value="PACKAGING_DETAIL">{fr ? "Détail de l’emballage" : "Packaging detail"}</option></select></label>
        <label>{fr ? "Conditionnement associé" : "Associated package"}<select name="packagingId"><option value="">{fr ? "Image générale du produit" : "General product image"}</option>{product.variants.flatMap((variant) => variant.packagings.map((packaging) => <option key={packaging.id} value={packaging.id}>{fr ? packaging.nameFr : packaging.nameEn} · {packaging.unitsPerPackage}</option>))}</select></label>
        <label>{fr ? "URL source (facultative)" : "Source URL (optional)"}<input name="sourceUrl" type="url" placeholder="https://…" /></label>
        <ProductImageInput locale={locale} name="files" />
        <p className="muted">{fr ? "Jusqu’à 5 images JPEG, PNG ou WebP, 4 Mo au total par envoi." : "Up to 5 JPEG, PNG or WebP images, 4 MB total per upload."}</p>
        <button className="button" disabled={busy}>{fr ? "Charger les images" : "Upload images"}</button>
      </form>
    </section>
    {message && <p role="status" className="panel">{message}</p>}
  </div>;
}
