import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { PublicFooter } from "@/components/public-footer";
import { PublicHeader } from "@/components/public-header";
import { prisma } from "@/lib/prisma";
import { publicPageMetadata } from "@/lib/site-metadata";

export const dynamic = "force-dynamic";

const sourcingAreas = [
  { slug: "beverages", en: "Beverages", fr: "Boissons", noteEn: "Drinks for business and retail needs", noteFr: "Boissons pour les besoins des professionnels et détaillants" },
  { slug: "confectionery", en: "Confectionery", fr: "Confiserie", noteEn: "Sweets and confectionery products", noteFr: "Confiseries et produits sucrés" },
  { slug: "biscuits-snacks", en: "Biscuits & snacks", fr: "Biscuits et snacks", noteEn: "Biscuits, wafers and packaged snacks", noteFr: "Biscuits, gaufrettes et snacks emballés" },
  { slug: "personal-care-hygiene", en: "Personal care & hygiene", fr: "Hygiène et soins corporels", noteEn: "Deodorants, razors, soaps and hygiene items", noteFr: "Déodorants, rasoirs, savons et produits d’hygiène" },
  { slug: "general-merchandise", en: "General merchandise", fr: "Bazar et articles divers", noteEn: "Batteries, shoe care and everyday essentials", noteFr: "Piles, entretien des chaussures et articles essentiels" },
  { slug: "chocolate", en: "Chocolate", fr: "Chocolat", noteEn: "Chocolate and confectionery products", noteFr: "Chocolat et produits de confiserie" },
];

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const fr = locale === "fr";
  const title = fr ? "Approvisionnement professionnel à Douala" : "Business supply and distribution in Douala";
  const description = fr
      ? "Présentez votre besoin à ETS ODEM à Douala. Les produits, formats, disponibilités et conditions sont confirmés dans un devis."
      : "Tell ETS ODEM in Douala what your business needs. Products, pack sizes, availability and terms are confirmed in a quotation.";
  return publicPageMetadata({ locale, path: "", title, description });
}

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const fr = locale === "fr";
  const content = await prisma.websiteContent.findUnique({ where: { key: "home" } }).catch(() => null);
  const categories = await prisma.productCategory.findMany({
    where: { active: true, publicVisible: true },
    orderBy: { displayOrder: "asc" },
    select: { slug: true, nameEn: true, nameFr: true, descriptionEn: true, descriptionFr: true },
    take: 6,
  }).catch(() => []);
  const areas = categories.length ? categories.map((category) => ({
    slug: category.slug,
    en: category.nameEn,
    fr: category.nameFr,
    noteEn: category.descriptionEn || (fr ? "À confirmer selon votre besoin" : "Discuss your specific requirement"),
    noteFr: category.descriptionFr || "À confirmer selon votre besoin",
  })) : sourcingAreas;
  const title = content?.published
    ? (fr ? content.titleFr : content.titleEn)
    : (fr ? "Un approvisionnement fiable, pensé pour votre activité." : "Reliable supply, shaped around your business.");
  const intro = content?.published
    ? (fr ? content.bodyFr : content.bodyEn)
    : (fr
      ? "ODEM est une entreprise camerounaise de commerce de gros, d’approvisionnement et de distribution B2B, basée à Bekoko, Bonaberi, Douala. Nous accompagnons les détaillants, grossistes et organisations dans leurs besoins en biens de consommation courante et fournitures."
      : "ODEM is a Cameroonian B2B wholesaling, supply and distribution enterprise based in Bekoko, Bonaberi, Douala. We support retailers, wholesalers and organizations with fast-moving consumer goods and commercial supply requirements.");

  return <>
    <PublicHeader locale={locale} />
    <main>
      <section className="home-hero">
        <div className="container home-hero-grid">
          <div className="home-hero-copy">
            <p className="eyebrow">ETS ODEM <span>·</span> DOUALA, CAMEROON</p>
            <h1>{title}</h1>
            <p className="home-hero-intro">{intro}</p>
            <div className="home-hero-actions">
              <Link className="home-primary-button" href={`/${locale}/quote`}>{fr ? "Demander un devis" : "Request a quotation"}<span aria-hidden="true">↗</span></Link>
              <Link className="home-secondary-link" href={`/${locale}/products`}>{fr ? "Explorer les catégories" : "Explore sourcing areas"}<span aria-hidden="true">→</span></Link>
            </div>
            <div className="home-location"><span className="home-location-dot" aria-hidden="true" />{fr ? "Basé à Bekoko, Bonaberi · Douala" : "Based in Bekoko, Bonaberi · Douala"}</div>
          </div>
          <figure className="home-hero-visual">
            <picture className="home-hero-picture">
              <source media="(max-width: 600px)" srcSet="/media/home-hero-mobile.webp" type="image/webp" />
              <Image src="/media/home-hero-desktop.webp" alt={fr ? "Sélection de produits de grande consommation présentés par ODEM" : "A selection of fast-moving consumer goods supplied by ODEM"} fill priority sizes="(max-width: 800px) 100vw, 48vw" className="home-hero-image" />
            </picture>
          </figure>
        </div>
      </section>

      <section className="home-assurance" aria-label={fr ? "Informations de confiance" : "Business information"}>
        <div className="container home-assurance-inner">
          <div><span className="assurance-icon" aria-hidden="true">⌖</span><p><strong>{fr ? "Ancrage local" : "Local presence"}</strong><small>{fr ? "Bekoko, Bonaberi, Douala" : "Bekoko, Bonaberi, Douala"}</small></p></div>
          <div><span className="assurance-icon" aria-hidden="true">↔</span><p><strong>{fr ? "Échange bilingue" : "Bilingual communication"}</strong><small>{fr ? "Français et anglais" : "French and English"}</small></p></div>
          <div><span className="assurance-icon" aria-hidden="true">✓</span><p><strong>{fr ? "Conditions confirmées" : "Terms confirmed"}</strong><small>{fr ? "Devis avant engagement" : "Quotation before commitment"}</small></p></div>
        </div>
      </section>

      <section className="section home-categories">
        <div className="container">
          <div className="section-heading home-section-heading">
            <div><p className="eyebrow">{fr ? "APPROVISIONNEMENT" : "SOURCING"}</p><h2>{fr ? "Parlons de vos besoins produits" : "Let’s discuss your product needs"}</h2></div>
            <p>{fr ? "Les catégories ci-dessous indiquent des domaines de demande, pas un stock garanti." : "These categories are areas to enquire about; they do not represent guaranteed stock."}</p>
          </div>
          <div className="home-category-grid">
            {areas.map((area, index) => <Link className="home-category-card" href={`/${locale}/quote`} key={area.slug}>
              <span className="home-category-index">0{index + 1}</span>
              <span className="home-category-arrow" aria-hidden="true">↗</span>
              <h3>{fr ? area.fr : area.en}</h3>
              <p>{fr ? area.noteFr : area.noteEn}</p>
              <span className="home-card-link">{fr ? "Demander les options" : "Ask about options"} <span aria-hidden="true">→</span></span>
            </Link>)}
          </div>
          <p className="home-stock-note">{fr ? "Chaque produit, marque, format, quantité, disponibilité et condition de livraison doit être confirmé par ODEM avant toute commande." : "Product, brand, pack size, quantity, availability and delivery terms are confirmed by ODEM before any order."}</p>
        </div>
      </section>

      <section className="home-process-section">
        <div className="container home-process-layout">
          <div className="home-process-heading"><p className="eyebrow">{fr ? "SIMPLE ET CLAIR" : "CLEAR FROM THE START"}</p><h2>{fr ? "Comment fonctionne votre demande" : "How your enquiry works"}</h2><p>{fr ? "Vous gardez une visibilité claire avant de décider." : "You get clear information before you decide."}</p><Link className="home-process-cta" href={`/${locale}/quote`}>{fr ? "Commencer une demande" : "Start an enquiry"}<span aria-hidden="true">→</span></Link></div>
          <ol className="home-process-list">
            <li><span>01</span><div><h3>{fr ? "Décrivez votre besoin" : "Tell us what you need"}</h3><p>{fr ? "Indiquez les articles, les volumes et votre destination." : "Share the products, quantities and destination you have in mind."}</p></div></li>
            <li><span>02</span><div><h3>{fr ? "Nous vérifions les options" : "We confirm the options"}</h3><p>{fr ? "ODEM confirme les produits, formats et disponibilités possibles." : "ODEM checks the products, pack sizes and possible availability."}</p></div></li>
            <li><span>03</span><div><h3>{fr ? "Vous examinez le devis" : "Review the quotation"}</h3><p>{fr ? "Prix et conditions sont présentés pour examen avant toute commande." : "Pricing and terms are provided for your review before an order is placed."}</p></div></li>
          </ol>
        </div>
      </section>

      <section className="home-contact-cta"><div className="container home-contact-inner"><div><p className="eyebrow">{fr ? "UN BESOIN À DISCUTER ?" : "HAVE A REQUIREMENT?"}</p><h2>{fr ? "Parlons de votre prochain approvisionnement." : "Let’s talk about your next supply requirement."}</h2><p>{fr ? "Une demande détaillée nous aide à vous répondre avec précision." : "A clear enquiry helps us respond with the right details."}</p></div><Link className="home-primary-button" href={`/${locale}/quote`}>{fr ? "Contacter ODEM" : "Contact ODEM"}<span aria-hidden="true">↗</span></Link></div></section>
    </main>
    <PublicFooter locale={locale} />
  </>;
}
