import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Building2, ClipboardList, House, LogIn, Mail, Menu, PackageSearch, Truck, UserRoundPlus } from "lucide-react";
import { BrandLockup } from "@/components/brand-lockup";
export async function PublicHeader({ locale }: { locale: string }) {
 const t = await getTranslations("nav");
 const links = <>
  <Link className="nav-item" href={`/${locale}`}><House aria-hidden="true"/><span>{t("home")}</span></Link>
  <Link className="nav-item" href={`/${locale}/about`}><Building2 aria-hidden="true"/><span>{t("about")}</span></Link>
  <Link className="nav-item" href={`/${locale}/products`}><PackageSearch aria-hidden="true"/><span>{t("products")}</span></Link>
  <Link className="nav-item" href={`/${locale}/services`}><Truck aria-hidden="true"/><span>{t("services")}</span></Link>
  <Link className="nav-item nav-quote-link" href={`/${locale}/quote`}><ClipboardList aria-hidden="true"/><span>{t("quote")}</span></Link>
  <Link className="nav-item" href={`/${locale}/contact`}><Mail aria-hidden="true"/><span>{t("contact")}</span></Link>
  <Link className="nav-item nav-login-link" href={`/${locale}/login`}><LogIn aria-hidden="true"/><span>{locale === "fr" ? "Connexion" : "Sign in"}</span></Link>
  <Link className="nav-item nav-account-cta" href={`/${locale}/register`}><UserRoundPlus aria-hidden="true"/><span>{locale === "fr" ? "Ouvrir un compte" : "Open account"}</span></Link>
  <span className="language-switch"><span className="country-flag" role="img" aria-label={locale === "fr" ? "Drapeau du Cameroun" : "Cameroon flag"}>🇨🇲</span><Link href="/en" lang="en" aria-label="English">EN</Link><Link href="/fr" lang="fr" aria-label="Français">FR</Link></span>
 </>;
 return <header className="header public-header"><div className="container header-inner">
  <BrandLockup href={`/${locale}`} subtitle={locale === "fr" ? "Commerce & distribution" : "Trade & distribution"}/>
  <nav className="nav desktop-nav" aria-label={locale === "fr" ? "Navigation principale" : "Main navigation"}>{links}</nav>
  <details className="mobile-nav"><summary aria-label={locale === "fr" ? "Ouvrir le menu" : "Open menu"}><Menu aria-hidden="true" size={21}/></summary><nav className="mobile-nav-panel" aria-label={locale === "fr" ? "Navigation principale" : "Main navigation"}>{links}</nav></details>
 </div></header>;
}
