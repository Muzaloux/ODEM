"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function EmployeeProfileForm({ locale, firstName, lastName, email, telephone, role }: { locale: string; firstName: string; lastName: string; email: string; telephone: string | null; role: string }) {
  const fr = locale === "fr";
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function save(formData: FormData) {
    setBusy(true); setMessage("");
    const response = await fetch("/api/account/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(formData)) });
    const result = await response.json();
    setBusy(false);
    if (!response.ok) { setMessage(result.error || "Unable to save profile."); return; }
    setMessage(fr ? "Profil mis à jour." : "Profile updated."); router.refresh();
  }
  const initials = `${firstName[0] ?? ""}${lastName[0] ?? ""}`.toUpperCase();
  return <>
    <section className="panel profile-card"><div className="profile-avatar" aria-hidden="true">{initials}</div><div><h2>{firstName} {lastName}</h2><p>{role}</p><p>{email}</p><p>{telephone || (fr ? "Téléphone non renseigné" : "No phone number configured")}</p></div></section>
    <form className="panel form-grid" action={save}><h2>{fr ? "Modifier le profil" : "Edit profile"}</h2><label>{fr ? "Prénom" : "First name"}<input name="firstName" required maxLength={80} defaultValue={firstName}/></label><label>{fr ? "Nom" : "Last name"}<input name="lastName" required maxLength={80} defaultValue={lastName}/></label><label>{fr ? "Téléphone" : "Telephone"}<input name="telephone" type="tel" maxLength={40} defaultValue={telephone ?? ""}/></label><label>{fr ? "E-mail" : "Email"}<input value={email} disabled readOnly/></label><button disabled={busy} type="submit">{busy ? (fr ? "Enregistrement…" : "Saving…") : (fr ? "Enregistrer" : "Save profile")}</button>{message && <p role="status">{message}</p>}</form>
  </>;
}
