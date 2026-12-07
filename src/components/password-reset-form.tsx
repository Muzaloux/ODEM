"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { BrandLockup } from "@/components/brand-lockup";
import { createClient } from "@/lib/supabase/client";

export function PasswordResetForm({ locale, accountType }: { locale: string; accountType: "employee" | "customer" }) {
  const [ready, setReady] = useState(false);
  const [invalidLink, setInvalidLink] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const fr = locale === "fr";
  const loginHref = accountType === "employee" ? `/${locale}/admin/login` : `/${locale}/login`;

  useEffect(() => {
    const supabase = createClient();
    let mounted = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setReady(Boolean(data.session));
        setInvalidLink(!data.session);
      }
    }).catch(() => {
      if (mounted) setInvalidLink(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted && session) {
        setReady(true);
        setInvalidLink(false);
      }
    });
    return () => { mounted = false; subscription.unsubscribe(); };
  }, []);

  async function updatePassword(form: FormData) {
    setError("");
    const password = String(form.get("password"));
    if (password !== String(form.get("confirmPassword"))) {
      setError(fr ? "Les mots de passe ne correspondent pas." : "The passwords do not match.");
      return;
    }
    setPending(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(fr ? "Impossible de modifier le mot de passe. Demandez un nouveau lien et réessayez." : "We couldn’t update your password. Request a new link and try again.");
        setPending(false);
        return;
      }
      await supabase.auth.signOut();
      setComplete(true);
    } catch {
      setError(fr ? "Le service de réinitialisation est indisponible. Réessayez." : "The password reset service is unavailable. Please try again.");
    }
    setPending(false);
  }

  return <main className="auth-screen"><section className="form login-card password-reset-card">
    <BrandLockup href={`/${locale}`} subtitle={fr ? "Récupération du compte" : "Account recovery"}/>
    {complete ? <div className="login-heading password-reset-result"><p className="eyebrow">{fr ? "MOT DE PASSE MODIFIÉ" : "PASSWORD UPDATED"}</p><h1>{fr ? "Votre compte est prêt" : "You’re all set"}</h1><p className="muted">{fr ? "Votre mot de passe a été mis à jour. Connectez-vous avec votre nouveau mot de passe." : "Your password has been updated. Sign in using your new password."}</p><Link className="button password-reset-login" href={loginHref}>{fr ? "Continuer vers la connexion" : "Continue to sign in"}</Link></div> : invalidLink ? <div className="login-heading password-reset-result"><p className="eyebrow">{fr ? "LIEN EXPIRÉ OU INVALIDE" : "LINK EXPIRED OR INVALID"}</p><h1>{fr ? "Demandez un nouveau lien" : "Request a new link"}</h1><p className="muted">{fr ? "Ce lien a déjà été utilisé ou a expiré. Demandez-en un nouveau pour réinitialiser votre mot de passe." : "This link has expired or was already used. Request a new one to reset your password."}</p><Link className="button password-reset-login" href={`/${locale}/forgot-password?account=${accountType}`}>{fr ? "Demander un nouveau lien" : "Request a new link"}</Link></div> : <>
      <div className="login-heading"><p className="eyebrow">ETS ODEM · {fr ? "ACCÈS SÉCURISÉ" : "SECURE ACCESS"}</p><h1>{fr ? "Choisir un nouveau mot de passe" : "Choose a new password"}</h1><p className="muted">{fr ? "Utilisez au moins 14 caractères pour sécuriser votre compte." : "Use at least 14 characters to keep your account secure."}</p></div>
      {!ready ? <p className="password-reset-notice" role="status">{fr ? "Vérification de votre lien sécurisé…" : "Verifying your secure reset link…"}</p> : <form action={updatePassword}>
        <label htmlFor="reset-password">{fr ? "Nouveau mot de passe" : "New password"}</label><input id="reset-password" name="password" type="password" autoComplete="new-password" minLength={14} maxLength={256} required/>
        <label htmlFor="confirm-reset-password">{fr ? "Confirmer le mot de passe" : "Confirm password"}</label><input id="confirm-reset-password" name="confirmPassword" type="password" autoComplete="new-password" minLength={14} maxLength={256} required/>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <Button type="submit" variant="default" className="mt-5" disabled={pending}>{pending ? (fr ? "Mise à jour…" : "Updating…") : (fr ? "Enregistrer le nouveau mot de passe" : "Save new password")}</Button>
      </form>}
      <p className="login-help"><Link href={loginHref}>{fr ? "Retour à la connexion" : "Back to sign in"}</Link></p>
    </>}
  </section></main>;
}
