"use client";

import { useEffect, useState } from "react";

type RequestedItem = { productId?: string; productName: string; variantId?: string; packagingId?: string; quantity?: string; unit?: string };
const EMPTY_ITEMS: RequestedItem[] = [];
export function PublicEnquiryForm({ locale, requestedItems = EMPTY_ITEMS }: { locale: string; requestedItems?: RequestedItem[] }) {
  const fr = locale === "fr";
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState(requestedItems);
  useEffect(() => { try { const saved = JSON.parse(sessionStorage.getItem("odem-request-basket") || "[]"); if (Array.isArray(saved)) setItems([...requestedItems, ...saved]); } catch { /* Ignore unavailable or malformed browser storage. */ } }, [requestedItems]);
  async function submit(formData: FormData) {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/public/enquiries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: formData.get("name"), organization: formData.get("organization"), email: formData.get("email"), telephone: formData.get("telephone"), message: formData.get("message"), locale, requestedItems: items }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to submit.");
      setMessage(fr ? `Merci. Votre demande ${result.reference} a été envoyée à notre équipe.` : `Thank you. Your request ${result.reference} has been sent to our team.`);
      sessionStorage.removeItem("odem-request-basket"); setItems([]);
      (document.getElementById("enquiry-form") as HTMLFormElement | null)?.reset();
    } catch (e) { setError(e instanceof Error ? e.message : (fr ? "Échec de l’envoi." : "Submission failed.")); }
    finally { setBusy(false); }
  }
  return <form id="enquiry-form" className="form public-enquiry" action={async (formData) => submit(formData)}>
    <h2>{fr ? "Décrivez votre besoin" : "Tell us what you need"}</h2>
    <label>{fr ? "Nom complet" : "Full name"}<input required name="name" maxLength={180} autoComplete="name" /></label>
    <label>{fr ? "Entreprise (facultatif)" : "Organization (optional)"}<input name="organization" maxLength={180} autoComplete="organization" /></label>
    <label>{fr ? "Adresse e-mail" : "Email"}<input name="email" type="email" maxLength={254} autoComplete="email" /></label>
    <label>{fr ? "Téléphone" : "Telephone"}<input name="telephone" type="tel" maxLength={40} autoComplete="tel" /></label>
    <p className="muted">{fr ? "Indiquez un e-mail ou un numéro de téléphone." : "Provide an email address or telephone number."}</p>
    <label>{fr ? "Votre demande" : "Your request"}<textarea name="message" required minLength={5} maxLength={3000} rows={5} /></label>
    {items.length > 0 && <div className="requested-items"><strong>{fr ? "Produits demandés" : "Requested products"}</strong>{items.map((item,index) => <p key={`${item.productId}-${item.variantId}-${index}`}>{item.productName}{item.quantity ? ` · ${item.quantity} ${item.unit ?? ""}` : ""} <button type="button" aria-label={fr?"Supprimer":"Remove"} onClick={()=>{const next=items.filter((_,i)=>i!==index);setItems(next);try{sessionStorage.setItem("odem-request-basket",JSON.stringify(next));}catch{setError(fr?"Impossible de mettre à jour le panier.":"Could not update the request basket.");}}}>×</button></p>)}</div>}
    {error && <p role="alert" className="form-error">{error}</p>}{message && <p role="status" className="form-success">{message}</p>}
    <button className="button" disabled={busy}>{busy ? (fr ? "Envoi…" : "Sending…") : (fr ? "Envoyer la demande" : "Send enquiry")}</button>
  </form>;
}
