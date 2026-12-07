import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { BrandLockup } from "@/components/brand-lockup";

export async function PublicFooter({ locale = "en" }: { locale?: string }) {
  const fr = locale === "fr";
  const company = await prisma.companyProfile.findFirst({ orderBy: { createdAt: "asc" } }).catch(() => null);
  const name = company?.tradingName || "ETS ODEM";
  const phone = company?.telephone || "+237 677 813 000";
  const email = company?.email || "foncha21@yahoo.com";
  const links = [
    { href: "", label: fr ? "Accueil" : "Home" },
    { href: "/about", label: fr ? "À propos" : "About ODEM" },
    { href: "/products", label: fr ? "Produits" : "Products" },
    { href: "/services", label: fr ? "Distribution" : "Distribution services" },
    { href: "/quote", label: fr ? "Demander un devis" : "Request a quotation" },
    { href: "/contact", label: fr ? "Contact" : "Contact" },
  ];

  return <footer className="footer">
    <div className="container footer-inner">
      <section className="footer-brand" aria-label={fr ? "À propos d’ODEM" : "About ODEM"}>
        <BrandLockup href={`/${locale}`} subtitle={fr ? "Commerce & distribution" : "Trade & distribution"} />
        <p>{fr
          ? "Approvisionnement et distribution de biens de consommation pour les entreprises."
          : "Business supply and distribution for consumer goods and everyday commercial needs."}</p>
      </section>

      <nav className="footer-links" aria-label={fr ? "Navigation du pied de page" : "Footer navigation"}>
        <h2 className="footer-label">{fr ? "Explorer" : "Explore"}</h2>
        {links.map((link) => <Link href={`/${locale}${link.href}`} key={link.href || "home"}>{link.label}</Link>)}
      </nav>

      <section className="footer-contact">
        <h2 className="footer-label">{fr ? "Nous contacter" : "Contact ODEM"}</h2>
        <a href={`tel:${phone.replace(/[^+\d]/g, "")}`}>{phone}</a>
        <a href={`mailto:${email}`}>{email}</a>
        <address>{company?.address || (fr ? "Douala, Cameroun" : "Douala, Cameroon")}</address>
      </section>

      <section className="footer-legal">
        <h2 className="footer-label">{fr ? "Informations légales" : "Business details"}</h2>
        {company?.registeredName ? <p><span>{fr ? "Raison sociale" : "Registered name"}</span>{company.registeredName}</p> : null}
        {company?.legalStructure ? <p><span>{fr ? "Forme juridique" : "Legal structure"}</span>{company.legalStructure}</p> : null}
        {company?.niu ? <p><span>NIU</span>{company.niu}</p> : null}
        {company?.rccm ? <p><span>RCCM</span>{company.rccm}</p> : null}
        <Link href={`/${locale}/privacy`}>{fr ? "Politique de confidentialité" : "Privacy notice"}</Link>
        <Link href={`/${locale}/terms`}>{fr ? "Conditions du portail" : "Customer portal terms"}</Link>
      </section>

      <div className="footer-bottom">
        <small>© {new Date().getFullYear()} {name}. {fr ? "Tous droits réservés." : "All rights reserved."}</small>
        <small>{fr ? "Basé à Douala, Cameroun" : "Based in Douala, Cameroon"}</small>
      </div>
    </div>
  </footer>;
}
