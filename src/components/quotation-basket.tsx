"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { productImageSrc } from "@/lib/product-image";

type BasketItem = { id: string; quantity: string; variantId: string; packagingId: string | null; product: { slug: string; nameEn: string; nameFr: string | null; brand: { name: string } | null; images: { storageKey: string; altTextEn: string | null; altTextFr: string | null }[] }; variant: { nameEn: string | null; nameFr: string | null; unitEn: string; unitFr: string }; packaging: { nameEn: string; nameFr: string; unitsPerPackage: string } | null };

export function QuotationBasket({ items: initialItems, locale }: { items: BasketItem[]; locale: string }) {
  const [items, setItems] = useState(initialItems);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState("");
  const fr = locale === "fr";

  async function update(id: string, quantity: string) {
    setError("");
    if (!/^\d+(?:\.\d{1,4})?$/.test(quantity) || Number(quantity) <= 0) return;
    const response = await fetch(`/api/portal/quotation-basket/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ quantity }) });
    if (!response.ok) { setError(fr ? "La quantité n’a pas pu être modifiée." : "The quantity could not be updated."); return; }
    setItems((current) => current.map((item) => item.id === id ? { ...item, quantity } : item));
  }

  async function remove(id: string) {
    setError(""); const response = await fetch(`/api/portal/quotation-basket/${id}`, { method: "DELETE" });
    if (!response.ok) { setError(fr ? "L’article n’a pas pu être retiré." : "The item could not be removed."); return; }
    setItems((current) => current.filter((item) => item.id !== id));
  }

  async function submitRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/portal/quotation-requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: form.get("message") }) });
    const result = await response.json().catch(() => ({})); setBusy(false);
    if (!response.ok) { setError(result.error ?? (fr ? "La demande n’a pas pu être envoyée." : "The request could not be submitted.")); return; }
    setItems([]); setSubmitted(result.reference ?? "");
  }

  if (submitted) return <section className="portal-empty-state"><span className="registration-success-icon">✓</span><p className="eyebrow">{fr ? "DEMANDE TRANSMISE" : "REQUEST SENT"}</p><h1>{fr ? "Votre demande de devis est envoyée" : "Your quotation request is on its way"}</h1><p className="muted">{fr ? "Référence" : "Reference"}: <strong>{submitted}</strong>. {fr ? "L’équipe commerciale examinera les articles et confirmera les conditions." : "Our commercial team will review the items and confirm the terms."}</p><Link className="button" href={`/${locale}/portal/quotations`}>{fr ? "Voir mes devis" : "View my quotations"}</Link></section>;

  return <div className="portal-basket-layout"><section className="portal-card"><div className="portal-section-heading"><div><p className="eyebrow">{fr ? "DEMANDE COMMERCIALE" : "COMMERCIAL REQUEST"}</p><h1>{fr ? "Panier de devis" : "Quotation basket"}</h1></div><span className="portal-count-badge">{items.length} {fr ? "articles" : "items"}</span></div>
    {items.length ? <div className="portal-basket-items">{items.map((item) => { const name = fr ? item.product.nameFr ?? item.product.nameEn : item.product.nameEn; return <article className="portal-basket-item" key={item.id}><Link className="portal-basket-image" href={`/${locale}/portal/products/${item.product.slug}`}>{item.product.images[0] ? <Image src={productImageSrc(item.product.images[0].storageKey)} unoptimized alt={(fr ? item.product.images[0].altTextFr : item.product.images[0].altTextEn) || name} fill sizes="100px" /> : <span>{name.slice(0, 1)}</span>}</Link><div className="portal-basket-item-copy"><Link href={`/${locale}/portal/products/${item.product.slug}`}><strong>{name}</strong></Link><small>{item.product.brand?.name ?? "ODEM"} · {fr ? item.variant.nameFr ?? item.variant.nameEn ?? item.variant.unitFr : item.variant.nameEn ?? item.variant.unitEn}{item.packaging ? ` · ${fr ? item.packaging.nameFr : item.packaging.nameEn} (${item.packaging.unitsPerPackage})` : ""}</small><span className="portal-price-on-request">{fr ? "Prix confirmé dans le devis" : "Pricing confirmed in quotation"}</span></div><label className="portal-quantity-label">{fr ? "Quantité" : "Quantity"}<input type="number" min="1" step="0.0001" defaultValue={item.quantity} onBlur={(event) => void update(item.id, event.currentTarget.value)} aria-label={fr ? `Quantité de ${name}` : `Quantity of ${name}`} /></label><button type="button" className="portal-remove-button" onClick={() => void remove(item.id)} aria-label={fr ? `Retirer ${name}` : `Remove ${name}`}>×</button></article>; })}</div> : <div className="portal-empty-inline"><p>{fr ? "Votre panier de devis est vide." : "Your quotation basket is empty."}</p><Link href={`/${locale}/portal/products`}>{fr ? "Parcourir le catalogue →" : "Browse the catalogue →"}</Link></div>}
    <form className="portal-request-form" onSubmit={submitRequest}><label htmlFor="request-message">{fr ? "Précisions pour l’équipe commerciale" : "Notes for our commercial team"} <span className="optional">{fr ? "(facultatif)" : "(optional)"}</span></label><textarea id="request-message" name="message" maxLength={3000} placeholder={fr ? "Destination, délai souhaité ou autres détails utiles…" : "Destination, preferred timing, or other useful details…"} /><p className="portal-price-note">{fr ? "L’envoi ne crée pas de commande, de facture ou de réservation de stock. Les prix et la disponibilité sont confirmés dans le devis." : "Submitting does not create an order, invoice or stock reservation. Pricing and availability are confirmed in the quotation."}</p>{error ? <p role="alert" className="form-error">{error}</p> : null}<button className="portal-primary-button" type="submit" disabled={busy || !items.length}>{busy ? (fr ? "Envoi…" : "Submitting…") : (fr ? "Demander un devis" : "Request a quotation")}</button></form>
  </section><aside className="portal-card portal-basket-summary"><p className="eyebrow">{fr ? "RÉCAPITULATIF" : "SUMMARY"}</p><h2>{fr ? "Votre demande" : "Your request"}</h2><p>{fr ? "Les prix ne sont pas affichés tant qu’ils ne sont pas confirmés pour votre entreprise. Vous recevrez un devis à examiner." : "Prices are confirmed for your business in a quotation. You will be able to review the terms before accepting."}</p><div className="portal-summary-row"><span>{fr ? "Articles" : "Items"}</span><strong>{items.length}</strong></div><div className="portal-summary-row"><span>{fr ? "Total estimé" : "Estimated total"}</span><strong>{fr ? "À confirmer" : "To be confirmed"}</strong></div><span className="portal-summary-secure">{fr ? "Demande privée associée à votre compte." : "Private request linked to your account."}</span></aside></div>;
}
