import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BrandLockup } from "@/components/brand-lockup";
export async function PublicHeader({ locale }: { locale: string }) {
 const t = await getTranslations("nav");
 const links = <>
  <Link href={`/${locale}`}>{t("home")}</Link>
  <Link href={`/${locale}/about`}>{t("about")}</Link>
  <Link href={`/${locale}/products`}>{t("products")}</Link>
  <Link href={`/${locale}/services`}>{t("services")}</Link>
  <Link className="nav-cta" href={`/${locale}/quote`}>{t("quote")}</Link>
  <Link href={`/${locale}/contact`}>{t("contact")}</Link>
  <Link href={`/${locale}/login`}>{locale === "fr" ? "Espace client" : "Customer login"}</Link>
  <Link className="nav-account-cta" href={`/${locale}/register`}>{locale === "fr" ? "Créer un compte" : "Open account"}</Link>
  <span className="language-switch"><Link href="/en" lang="en" aria-label="English">EN</Link><Link href="/fr" lang="fr" aria-label="Français">FR</Link></span>
 </>;
 return <header className="header public-header"><div className="container header-inner">
  <BrandLockup href={`/${locale}`} subtitle={locale === "fr" ? "Commerce & distribution" : "Trade & distribution"}/>
  <nav className="nav desktop-nav" aria-label={locale === "fr" ? "Navigation principale" : "Main navigation"}>{links}</nav>
  <details className="mobile-nav"><summary aria-label={locale === "fr" ? "Ouvrir le menu" : "Open menu"}><span></span><span></span><span></span></summary><nav className="mobile-nav-panel" aria-label={locale === "fr" ? "Navigation principale" : "Main navigation"}>{links}</nav></details>
 </div></header>;
}
