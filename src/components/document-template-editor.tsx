"use client";

import { useState, type FormEvent } from "react";
import type { DocumentSettings } from "@/features/documents/config";

export function DocumentTemplateEditor({ initial, locale }: { initial: DocumentSettings; locale: string }) {
  const [settings, setSettings] = useState(initial);
  const [kind, setKind] = useState("invoice");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const fr = locale === "fr";
  const t = (en: string, french: string) => fr ? french : en;
  function update<K extends keyof DocumentSettings>(key: K, value: DocumentSettings[K]) {
    setSettings(current => ({ ...current, [key]: value }));
  }
  async function request(url: string, data: unknown, mode: "PUT" | "POST", filename?: string) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(url, { method: mode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      if (!response.ok) throw new Error((await response.json()).error);
      if (!filename) {
        setSettings(await response.json());
        setNotice(t("Template published.", "Modèle publié."));
        return;
      }
      const file = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = file;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(file), 30000);
    } catch (error) {
      setNotice(error instanceof Error && error.message ? error.message : t("Document request failed.", "La demande a échoué."));
    } finally { setBusy(false); }
  }
  function letter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void request("/api/admin/document-templates/letter", Object.fromEntries(new FormData(event.currentTarget)), "POST", "ODEM-letter.pdf");
  }

  return <>
    <section className="panel">
      <h2>{t("Document templates", "Modèles de documents")}</h2>
      <p>{t("Published revision", "Révision publiée")} {settings.revision}</p>
      <form className="form" onSubmit={event => { event.preventDefault(); void request("/api/admin/document-templates", settings, "PUT"); }}>
        <div className="form-row">
          <label>{t("Default language", "Langue par défaut")}<select value={settings.language} onChange={event => update("language", event.target.value === "en" ? "en" : "fr")}><option value="fr">Français</option><option value="en">English</option></select></label>
          <label>{t("Primary colour", "Couleur principale")}<input type="color" value={settings.primary} onChange={event => update("primary", event.target.value)} /></label>
          <label>{t("Secondary colour", "Couleur secondaire")}<input type="color" value={settings.secondary} onChange={event => update("secondary", event.target.value)} /></label>
          <label>{t("Footer text", "Texte de pied de page")}<input maxLength={180} value={settings.footer} onChange={event => update("footer", event.target.value)} /></label>
          <label>{t("Payment instructions (EN)", "Instructions de paiement (EN)")}<textarea maxLength={1400} value={settings.paymentEn} onChange={event => update("paymentEn", event.target.value)} /></label>
          <label>{t("Payment instructions (FR)", "Instructions de paiement (FR)")}<textarea maxLength={1400} value={settings.paymentFr} onChange={event => update("paymentFr", event.target.value)} /></label>
          <label>{t("Authorized signatory", "Signataire autorisé")}<input maxLength={160} value={settings.signatory} onChange={event => update("signatory", event.target.value)} /></label>
          <label><input type="checkbox" checked={settings.includeSignature} onChange={event => update("includeSignature", event.target.checked)} /> {t("Include a blank signature line", "Afficher une ligne de signature vierge")}</label>
        </div>
        <button type="submit" disabled={busy}>{t("Publish template", "Publier le modèle")}</button>
      </form>
      <div className="employee-actions">
        <label>{t("Specimen type", "Type de spécimen")}<select value={kind} onChange={event => setKind(event.target.value)}>
          {Object.entries({ invoice: t("Invoice", "Facture"), proforma: "Pro forma", quote: t("Quotation", "Devis"), "sales-order": t("Sales order", "Commande client"), delivery: t("Delivery note", "Bon de livraison"), receipt: t("Receipt", "Reçu"), "credit-note": t("Credit note", "Avoir"), statement: t("Customer statement", "Relevé client"), purchase: t("Purchase order", "Bon de commande"), letter: t("Letter", "Courrier") }).map(([key, name]) => <option value={key} key={key}>{name}</option>)}
        </select></label>
        <button className="button" type="button" disabled={busy} onClick={() => void request("/api/admin/document-templates/preview", { settings, type: kind }, "POST", "ODEM-template.pdf")}>{t("Download template preview", "Télécharger l’aperçu du modèle")}</button>
      </div>
      {notice && <p role="status">{notice}</p>}
    </section>
    <section className="panel">
      <h2>{t("Corporate letterhead", "Papier à en-tête")}</h2>
      <form className="form" onSubmit={letter}>
        <div className="form-row">
          <label>{t("Language", "Langue")}<select name="language" defaultValue={initial.language}><option value="fr">Français</option><option value="en">English</option></select></label>
          <label>{t("Recipient", "Destinataire")}<textarea name="recipient" required maxLength={500} /></label>
          <label>{t("Subject", "Objet")}<input name="subject" required maxLength={250} /></label>
        </div>
        <label>{t("Letter text", "Texte du courrier")}<textarea name="body" rows={8} required maxLength={16000} /></label>
        <button type="submit" disabled={busy}>{t("Download letter", "Télécharger le courrier")}</button>
      </form>
    </section>
  </>;
}
