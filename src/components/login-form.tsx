"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BrandLockup } from "@/components/brand-lockup";
import { signInToOdem } from "@/lib/supabase/auth-client";
import { PasswordVisibilityInput } from "@/components/password-visibility-input";

export function LoginForm({ locale }: { locale: string }) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const fr = locale === "fr";

  return <main className="auth-screen"><section className="form login-card">
    <BrandLockup href={`/${locale}`} subtitle={fr ? "Accès du personnel" : "Employee access"} />
    <div className="login-heading"><p className="eyebrow">ETS ODEM · DOUALA</p><h1>{fr ? "Bienvenue à nouveau" : "Welcome back"}</h1><p className="muted">{fr ? "Connectez-vous à votre espace d’administration sécurisé." : "Sign in to the secure ODEM administration workspace."}</p></div>
    <form action={async (data) => {
      setError(""); setPending(true);
      try {
        const result = await signInToOdem(String(data.get("email")), String(data.get("password")), "employee");
        if (result.error) { setError(fr ? "Identifiants invalides ou compte ODEM désactivé." : "Invalid credentials or inactive ODEM employee account."); setPending(false); return; }
        location.href = `/${locale}/admin`;
      } catch {
        setError(fr ? "Le service de connexion est indisponible." : "The sign-in service is unavailable."); setPending(false);
      }
    }}>
      <label htmlFor="email">Email</label><input id="email" name="email" type="email" required autoComplete="username" />
      <label htmlFor="password">{fr ? "Mot de passe" : "Password"}</label><PasswordVisibilityInput locale={locale} id="password" name="password" required autoComplete="current-password" />
      <p className="password-forgot-link"><Link href={`/${locale}/forgot-password?account=employee`}>{fr ? "Mot de passe oublié ?" : "Forgot password?"}</Link></p>
      <Button type="submit" variant="secondary" className="mt-5" disabled={pending}>{pending ? (fr ? "Connexion…" : "Signing in…") : (fr ? "Se connecter" : "Sign in")}</Button>
      {error && <p role="alert" className="form-error">{error}</p>}
    </form>
    <p className="login-help">{fr ? "Besoin d’aide ? Contactez votre administrateur." : "Need access? Contact your system administrator."}</p>
  </section></main>;
}
