"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { BrandLockup } from "@/components/brand-lockup";
import { createClient } from "@/lib/supabase/client";

export function PasswordResetRequestForm({ locale, accountType }: { locale: string; accountType: "employee" | "customer" }) {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const fr = locale === "fr";
  const loginHref = accountType === "employee" ? `/${locale}/admin/login` : `/${locale}/login`;

  return <main className="auth-screen"><section className="form login-card password-reset-card">
    <BrandLockup href={`/${locale}`} subtitle={fr ? "Récupération du compte" : "Account recovery"}/>
    <div className="login-heading"><p className="eyebrow">ETS ODEM · {fr ? "ACCÈS SÉCURISÉ" : "SECURE ACCESS"}</p><h1>{fr ? "Réinitialiser le mot de passe" : "Reset your password"}</h1><p className="muted">{fr ? "Saisissez l’adresse e-mail de votre compte. Nous vous enverrons un lien sécurisé pour choisir un nouveau mot de passe." : "Enter your account email. We’ll send a secure link so you can choose a new password."}</p></div>
    {sent ? <p className="password-reset-notice" role="status">{fr ? "Si un compte correspond à cette adresse, un lien de réinitialisation va vous être envoyé. Ouvrez-le dans ce navigateur." : "If an account matches that address, a reset link is on its way. Open it in this browser to continue."}</p> : <form action={async (form) => {
      setError("");
      setPending(true);
      const email = String(form.get("email")).trim();
      const next = `/${locale}/reset-password?account=${accountType}`;
      const callback = new URL(`/${locale}/auth/callback`, window.location.origin);
      callback.searchParams.set("next", next);
      try {
        const { error: requestError } = await createClient().auth.resetPasswordForEmail(email, { redirectTo: callback.toString() });
        if (requestError) setError(fr ? "Impossible d’envoyer le lien. Réessayez dans quelques instants." : "We couldn’t send the reset link. Please try again shortly.");
        else setSent(true);
      } catch {
        setError(fr ? "Le service de réinitialisation est indisponible. Réessayez." : "The password reset service is unavailable. Please try again.");
      }
      setPending(false);
    }}>
      <label htmlFor="reset-email">{fr ? "Adresse e-mail" : "Email address"}</label>
      <input id="reset-email" name="email" type="email" autoComplete="email" required maxLength={254}/>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <Button type="submit" variant="default" className="mt-5" disabled={pending}>{pending ? (fr ? "Envoi…" : "Sending…") : (fr ? "Envoyer le lien" : "Send reset link")}</Button>
    </form>}
    <p className="login-help"><Link href={loginHref}>{fr ? "Retour à la connexion" : "Back to sign in"}</Link></p>
  </section></main>;
}
