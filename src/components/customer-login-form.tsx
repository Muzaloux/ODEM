"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { BrandLockup } from "@/components/brand-lockup";
import { signInToOdem } from "@/lib/supabase/auth-client";
import { PasswordVisibilityInput } from "@/components/password-visibility-input";

export function CustomerLoginForm({ locale }: { locale: string }) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const fr = locale === "fr";
  return <main className="auth-screen"><section className="form login-card customer-login-card">
    <BrandLockup href={`/${locale}`} subtitle={fr ? "Espace client professionnel" : "Business customer portal"} />
    <div className="login-heading"><p className="eyebrow">ETS ODEM · DOUALA</p><h1>{fr ? "Votre espace professionnel" : "Your business account"}</h1><p className="muted">{fr ? "Connectez-vous pour consulter le catalogue, vos devis et vos commandes." : "Sign in to browse the catalogue and manage your quotations and orders."}</p></div>
    <form action={async (form) => { setPending(true); setError(""); try { const result = await signInToOdem(String(form.get("email")), String(form.get("password")), "customer"); if (result.error) { setError(fr ? "Connexion impossible. Vérifiez vos informations ou l’état de votre compte." : "Unable to sign in. Check your details or account status."); setPending(false); } else location.href = `/${locale}/portal`; } catch { setError(fr ? "Le service de connexion est indisponible." : "The sign-in service is unavailable."); setPending(false); } }}>
      <label htmlFor="customer-email">{fr ? "E-mail professionnel" : "Business email"}</label><input id="customer-email" name="email" type="email" required autoComplete="username" />
      <label htmlFor="customer-password">{fr ? "Mot de passe" : "Password"}</label><PasswordVisibilityInput locale={locale} id="customer-password" name="password" required autoComplete="current-password" />
      <p className="password-forgot-link"><Link href={`/${locale}/forgot-password?account=customer`}>{fr ? "Mot de passe oublié ?" : "Forgot password?"}</Link></p>
      <Button type="submit" variant="secondary" className="mt-5" disabled={pending}>{pending ? (fr ? "Connexion…" : "Signing in…") : (fr ? "Se connecter" : "Sign in")}</Button>
      {error ? <p role="alert" className="form-error">{error}</p> : null}
    </form>
    <p className="customer-auth-links"><Link href={`/${locale}/register`}>{fr ? "Créer un compte professionnel" : "Open a business account"}</Link></p>
    <p className="login-help">{fr ? "Accès réservé aux clients professionnels approuvés. Besoin d’aide ? Contactez l’équipe commerciale." : "For approved business customers. Need help? Contact our commercial team."}</p>
    <p className="customer-auth-staff">{fr ? "Personnel ODEM ?" : "ODEM employee?"} <Link href={`/${locale}/admin/login`}>{fr ? "Connexion du personnel" : "Employee sign in"}</Link></p>
  </section></main>;
}
