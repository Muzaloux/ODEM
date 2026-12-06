"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { BrandLockup } from "@/components/brand-lockup";

const businessTypes = ["SUPERMARKET", "RETAILER", "WHOLESALER", "DISTRIBUTOR", "PETROL_STATION", "CONVENIENCE_STORE", "HOTEL", "RESTAURANT", "CORPORATE", "OTHER"] as const;

export function CustomerRegistrationForm({ locale }: { locale: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(1);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [complete, setComplete] = useState(false);
  const fr = locale === "fr";

  function nextStep() {
    const fieldset = formRef.current?.querySelector< HTMLFieldSetElement >(`[data-step="${step}"]`);
    if (!fieldset) return;
    const invalid = Array.from(fieldset.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input,select,textarea")).find((field) => !field.checkValidity());
    if (invalid) { invalid.reportValidity(); return; }
    setStep((current) => Math.min(3, current + 1));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < 3) { nextStep(); return; }
    const form = event.currentTarget;
    const data = new FormData(form);
    if (data.get("password") !== data.get("passwordConfirm")) { setError(fr ? "Les mots de passe ne correspondent pas." : "The passwords do not match."); return; }
    setSubmitting(true); setError("");
    const response = await fetch("/api/public/customer-registration", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ registeredName: data.get("registeredName"), businessType: data.get("businessType"), country: data.get("country"), city: data.get("city"), streetAddress: data.get("streetAddress"), niu: data.get("niu"), registrationNumber: data.get("registrationNumber"), expectedRequirements: data.get("expectedRequirements"), firstName: data.get("firstName"), lastName: data.get("lastName"), email: data.get("email"), telephone: data.get("telephone"), whatsapp: data.get("whatsapp"), jobTitle: data.get("jobTitle"), preferredLanguage: data.get("preferredLanguage"), password: data.get("password"), acceptedPrivacy: data.get("acceptedPrivacy") === "on", acceptedTerms: data.get("acceptedTerms") === "on" }) });
    const result = await response.json().catch(() => ({}));
    setSubmitting(false);
    if (!response.ok) { setError(result.error ?? (fr ? "Vérifiez les informations saisies." : "Please check the information you entered.")); return; }
    setMessage(result.message ?? (fr ? "Votre demande a été transmise à l’équipe commerciale." : "Your application has been sent to the commercial team.")); setComplete(true);
  }

  if (complete) return <main className="auth-screen"><section className="form login-card registration-success"><BrandLockup href={`/${locale}`} subtitle={fr ? "Demande de compte professionnel" : "Business account application"}/><span className="registration-success-icon" aria-hidden="true">✓</span><p className="eyebrow">{fr ? "DEMANDE ENREGISTRÉE" : "APPLICATION RECEIVED"}</p><h1>{fr ? "Merci pour votre demande" : "Thank you for your application"}</h1><p className="muted">{fr ? "Votre compte est en attente d’examen par l’équipe commerciale. L’accès au catalogue professionnel sera disponible après approbation." : "Your account is awaiting review by the ODEM commercial team. Business catalogue access will be available after approval."}</p><p className="muted">{message}</p><Link className="button registration-return" href={`/${locale}/login`}>{fr ? "Retour à la connexion" : "Return to sign in"}</Link></section></main>;

  return <main className="auth-screen registration-screen"><section className="form login-card registration-card">
    <BrandLockup href={`/${locale}`} subtitle={fr ? "Compte client professionnel" : "Business customer account"}/>
    <div className="login-heading"><p className="eyebrow">ETS ODEM · DOUALA</p><h1>{fr ? "Créer un compte professionnel" : "Open a business account"}</h1><p className="muted">{fr ? "Les demandes sont examinées par notre équipe commerciale avant l’accès au catalogue." : "Applications are reviewed by our commercial team before catalogue access is enabled."}</p></div>
    <div className="registration-progress" aria-label={fr ? `Étape ${step} sur 3` : `Step ${step} of 3`}>{[1, 2, 3].map((number) => <span className={number === step ? "current" : number < step ? "complete" : ""} key={number}><b>{number < step ? "✓" : number}</b><small>{fr ? ["Entreprise", "Contact", "Sécurité"][number - 1] : ["Business", "Contact", "Security"][number - 1]}</small></span>)}</div>
    <form ref={formRef} onSubmit={submit}>
      <fieldset data-step="1" hidden={step !== 1}><legend>{fr ? "Informations de l’entreprise" : "Business information"}</legend>
        <label htmlFor="registeredName">{fr ? "Nom de l’entreprise ou nom commercial" : "Company or trading name"}</label><input id="registeredName" name="registeredName" required minLength={2} maxLength={180} autoComplete="organization" />
        <label htmlFor="businessType">{fr ? "Type d’activité" : "Business type"}</label><select id="businessType" name="businessType" required defaultValue=""><option value="" disabled>{fr ? "Sélectionnez une activité" : "Select a business type"}</option>{businessTypes.map((type) => <option value={type} key={type}>{fr ? ({SUPERMARKET:"Supermarché",RETAILER:"Détaillant",WHOLESALER:"Grossiste",DISTRIBUTOR:"Distributeur",PETROL_STATION:"Station-service",CONVENIENCE_STORE:"Commerce de proximité",HOTEL:"Hôtel",RESTAURANT:"Restaurant",CORPORATE:"Organisation / entreprise",OTHER:"Autre professionnel"}[type]) : ({SUPERMARKET:"Supermarket",RETAILER:"Retailer",WHOLESALER:"Wholesaler",DISTRIBUTOR:"Distributor",PETROL_STATION:"Petrol station",CONVENIENCE_STORE:"Convenience store",HOTEL:"Hotel",RESTAURANT:"Restaurant",CORPORATE:"Corporate organization",OTHER:"Other professional customer"}[type])}</option>)}</select>
        <div className="registration-form-row"><div><label htmlFor="country">{fr ? "Pays" : "Country"}</label><input id="country" name="country" required defaultValue="Cameroon" maxLength={100} /></div><div><label htmlFor="city">{fr ? "Ville" : "City"}</label><input id="city" name="city" required maxLength={100} autoComplete="address-level2" /></div></div>
        <label htmlFor="streetAddress">{fr ? "Adresse professionnelle" : "Business address"}</label><textarea id="streetAddress" name="streetAddress" required minLength={5} maxLength={1000} autoComplete="street-address" />
        <div className="registration-form-row"><div><label htmlFor="niu">NIU <span className="optional">{fr ? "(facultatif)" : "(optional)"}</span></label><input id="niu" name="niu" maxLength={80} /></div><div><label htmlFor="registrationNumber">{fr ? "N° RCCM / enregistrement" : "RCCM / registration no."} <span className="optional">{fr ? "(facultatif)" : "(optional)"}</span></label><input id="registrationNumber" name="registrationNumber" maxLength={100} /></div></div>
        <label htmlFor="expectedRequirements">{fr ? "Besoins d’approvisionnement envisagés" : "Expected purchasing requirements"} <span className="optional">{fr ? "(facultatif)" : "(optional)"}</span></label><textarea id="expectedRequirements" name="expectedRequirements" maxLength={1000} placeholder={fr ? "Produits, fréquence, volumes estimés…" : "Products, frequency, estimated volumes…"} />
      </fieldset>
      <fieldset data-step="2" hidden={step !== 2}><legend>{fr ? "Personne à contacter" : "Contact information"}</legend>
        <div className="registration-form-row"><div><label htmlFor="firstName">{fr ? "Prénom" : "First name"}</label><input id="firstName" name="firstName" required maxLength={80} autoComplete="given-name" /></div><div><label htmlFor="lastName">{fr ? "Nom" : "Last name"}</label><input id="lastName" name="lastName" required maxLength={80} autoComplete="family-name" /></div></div>
        <label htmlFor="email">{fr ? "E-mail professionnel" : "Business email"}</label><input id="email" name="email" type="email" required maxLength={254} autoComplete="email" />
        <div className="registration-form-row"><div><label htmlFor="telephone">{fr ? "Téléphone" : "Telephone"}</label><input id="telephone" name="telephone" type="tel" required minLength={6} maxLength={40} placeholder="+237 6XX XXX XXX" autoComplete="tel" /></div><div><label htmlFor="whatsapp">WhatsApp <span className="optional">{fr ? "(facultatif)" : "(optional)"}</span></label><input id="whatsapp" name="whatsapp" type="tel" maxLength={40} placeholder="+237 6XX XXX XXX" /></div></div>
        <label htmlFor="jobTitle">{fr ? "Fonction dans l’entreprise" : "Position in the business"} <span className="optional">{fr ? "(facultatif)" : "(optional)"}</span></label><input id="jobTitle" name="jobTitle" maxLength={100} autoComplete="organization-title" />
        <label htmlFor="preferredLanguage">{fr ? "Langue préférée" : "Preferred language"}</label><select id="preferredLanguage" name="preferredLanguage" defaultValue={locale}><option value="en">English</option><option value="fr">Français</option></select>
      </fieldset>
      <fieldset data-step="3" hidden={step !== 3}><legend>{fr ? "Sécurité du compte" : "Account security"}</legend>
        <label htmlFor="password">{fr ? "Mot de passe" : "Password"}</label><input id="password" name="password" type="password" required minLength={12} maxLength={256} autoComplete="new-password" aria-describedby="password-help" /><small id="password-help" className="field-help">{fr ? "12 caractères minimum, avec majuscule, minuscule, chiffre et symbole." : "At least 12 characters, including uppercase, lowercase, a number and a symbol."}</small>
        <label htmlFor="passwordConfirm">{fr ? "Confirmer le mot de passe" : "Confirm password"}</label><input id="passwordConfirm" name="passwordConfirm" type="password" required minLength={12} maxLength={256} autoComplete="new-password" />
        <label className="registration-consent"><input name="acceptedPrivacy" type="checkbox" required /> <span>{fr ? <>J’accepte la <Link href={`/${locale}/privacy`} target="_blank">politique de confidentialité</Link>.</> : <>I accept the <Link href={`/${locale}/privacy`} target="_blank">privacy notice</Link>.</>}</span></label>
        <label className="registration-consent"><input name="acceptedTerms" type="checkbox" required /> <span>{fr ? <>J’accepte les <Link href={`/${locale}/terms`} target="_blank">conditions d’utilisation</Link>.</> : <>I accept the <Link href={`/${locale}/terms`} target="_blank">terms of use</Link>.</>}</span></label>
      </fieldset>
      {error ? <p role="alert" className="form-error">{error}</p> : null}
      <div className="registration-controls">{step > 1 ? <button type="button" className="registration-back" onClick={() => setStep((current) => current - 1)}>{fr ? "← Retour" : "← Back"}</button> : <Link className="registration-back" href={`/${locale}/login`}>{fr ? "Déjà inscrit ? Connexion" : "Already registered? Sign in"}</Link>}{step < 3 ? <button type="button" className="registration-next" onClick={nextStep}>{fr ? "Continuer →" : "Continue →"}</button> : <button className="registration-next" type="submit" disabled={submitting}>{submitting ? (fr ? "Envoi…" : "Submitting…") : (fr ? "Envoyer la demande" : "Submit application")}</button>}</div>
    </form>
    <p className="login-help">{fr ? "L’accès au catalogue est accordé après approbation du compte. Cette approbation ne comprend pas automatiquement des conditions de crédit." : "Catalogue access is granted after account approval. Approval does not automatically include credit terms."}</p>
  </section></main>;
}
