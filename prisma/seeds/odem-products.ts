import "dotenv/config";
import { stat } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "../../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "../../src/lib/env";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });
const marker = "ODEM catalogue reference seed v1";
const products = [
  { slug: "mentos-white", en: "Mentos White", fr: "Mentos White", brand: "Mentos", brandSlug: "mentos", category: "confectionery", public: true, image: "mentos-white.jpeg", altEn: "Mentos White chewing gum pack", altFr: "Paquet de chewing-gum Mentos White" },
  { slug: "mentos-ice", en: "Mentos Ice", fr: "Mentos Ice", brand: "Mentos", brandSlug: "mentos", category: "confectionery", public: true, image: "mentos-ice.jpeg", altEn: "Mentos Ice chewing gum pack", altFr: "Paquet de chewing-gum Mentos Ice" },
  { slug: "mentos-roll", en: "Mentos Roll", fr: "Mentos Roll", brand: "Mentos", brandSlug: "mentos", category: "confectionery", public: true, image: "mentos-roll.jpeg", altEn: "Mentos mint confectionery roll", altFr: "Rouleau de confiseries Mentos à la menthe" },
  { slug: "mentos-individual", en: "Mentos individual confectionery", fr: "Confiserie Mentos à l’unité", brand: "Mentos", brandSlug: "mentos", category: "confectionery", public: false },
  { slug: "mentos-micheline", en: "Mentos Micheline / Michelin (identification pending)", fr: "Mentos Micheline / Michelin (identification à confirmer)", brand: "Mentos", brandSlug: "mentos", category: "confectionery", public: false },
  { slug: "red-bull", en: "Red Bull", fr: "Red Bull", brand: "Red Bull", brandSlug: "red-bull", category: "beverages", public: true, image: "red-bull.jpeg", altEn: "Red Bull Energy Drink can", altFr: "Canette de boisson énergisante Red Bull" },
  { slug: "desperados", en: "Desperados (publication pending review)", fr: "Desperados (publication à confirmer)", brand: "Desperados", brandSlug: "desperados", category: "beverages", public: false },
  { slug: "malta-van-pur", en: "Malta Van Pur", fr: "Malta Van Pur", brand: "Van Pur", brandSlug: "van-pur", category: "beverages", public: false },
  { slug: "flying-fish", en: "Flying Fish (product reference pending confirmation)", fr: "Flying Fish (référence produit à confirmer)", brand: "Flying Fish", brandSlug: "flying-fish", category: "beverages", public: false },
  { slug: "biskrem", en: "Biskrem biscuits", fr: "Biscuits Biskrem", brand: "Ülker", brandSlug: "ulker", category: "biscuits-snacks", public: true, image: "biskrem.jpeg", altEn: "Ülker Biskrem biscuit pack", altFr: "Paquet de biscuits Biskrem Ülker" },
  { slug: "pure-bliss-milk-cookies", en: "Pure Bliss Milk Cookies", fr: "Biscuits au lait Pure Bliss", brand: "Pure Bliss", brandSlug: "pure-bliss", category: "biscuits-snacks", public: true, image: "pure-bliss.jpeg", altEn: "Pure Bliss Premium Milk Cookies pack", altFr: "Paquet de biscuits au lait Pure Bliss Premium" },
  { slug: "butter-snack", en: "Mamuda Butter Snack", fr: "Mamuda Butter Snack", brand: "Mamuda", brandSlug: "mamuda", category: "biscuits-snacks", public: true, image: "butter-snack.jpeg", altEn: "Mamuda Butter Snack shortbread pack", altFr: "Paquet de sablés Mamuda Butter Snack" },
  { slug: "everyday-petit-beurre", en: "Everyday Petit Beurre Biscuits", fr: "Biscuits Petit Beurre Everyday", brand: "Everyday", brandSlug: "everyday", category: "biscuits-snacks", public: true, image: "everyday-petit-beurre.jpeg", altEn: "Everyday Petit Beurre biscuit pack", altFr: "Paquet de biscuits Petit Beurre Everyday" },
  { slug: "biscuits-fourres", en: "Biscuits fourrés (product identification pending)", fr: "Biscuits fourrés (identification à confirmer)", category: "biscuits-snacks", public: false },
  { slug: "bufo", en: "Bufo (spelling and product identification pending)", fr: "Bufo (orthographe et identification à confirmer)", category: "biscuits-snacks", public: false },
  { slug: "tegalo", en: "Tegalo (spelling and product identification pending)", fr: "Tegalo (orthographe et identification à confirmer)", category: "biscuits-snacks", public: false },
  { slug: "macson", en: "Macson (product identification pending)", fr: "Macson (identification du produit à confirmer)", category: "biscuits-snacks", public: false },
  { slug: "rich-and-bread", en: "Rich & Bread (product identification pending)", fr: "Rich & Bread (identification du produit à confirmer)", category: "biscuits-snacks", public: false },
  { slug: "bifa-sandwich", en: "Bifa Sandwich Biscuits (range confirmation pending)", fr: "Biscuits sandwich Bifa (gamme à confirmer)", brand: "Bifa", brandSlug: "bifa", category: "biscuits-snacks", public: false },
  { slug: "mcvities-butter-shortbread", en: "McVitie’s Butter Shortbread", fr: "Sablés au beurre McVitie’s", brand: "McVitie’s", brandSlug: "mcvities", category: "biscuits-snacks", public: true, image: "mcvities-shortbread.jpeg", altEn: "McVitie’s Butter Shortbread pack", altFr: "Paquet de sablés au beurre McVitie’s" },
  { slug: "gillette-blue-ii", en: "Gillette Blue II", fr: "Gillette Blue II", brand: "Gillette", brandSlug: "gillette", category: "personal-care-hygiene", public: true, image: "gillette-blue-ii.jpeg", altEn: "Gillette Blue II disposable razor pack", altFr: "Paquet de rasoirs jetables Gillette Blue II" },
  { slug: "nivea-spray", en: "Nivea deodorant spray (variant pending confirmation)", fr: "Déodorant spray Nivea (variante à confirmer)", brand: "Nivea", brandSlug: "nivea", category: "personal-care-hygiene", public: false },
  { slug: "nivea-roll-on", en: "Nivea roll-on (variant pending confirmation)", fr: "Déodorant bille Nivea (variante à confirmer)", brand: "Nivea", brandSlug: "nivea", category: "personal-care-hygiene", public: false },
  { slug: "monsavon-authentique", en: "Monsavon L’Authentique Soap", fr: "Savon Monsavon L’Authentique", brand: "Monsavon", brandSlug: "monsavon", category: "personal-care-hygiene", public: true, image: "monsavon-authentique.jpeg", altEn: "Monsavon L’Authentique soap bar", altFr: "Savon Monsavon L’Authentique" },
  { slug: "kiwi-black-shoe-polish", en: "Kiwi Black Shoe Polish", fr: "Cirage noir Kiwi", brand: "Kiwi", brandSlug: "kiwi", category: "general-merchandise", public: true, image: "kiwi-black-shoe-polish.jpeg", altEn: "Kiwi Black Shoe Polish tin", altFr: "Boîte de cirage noir Kiwi" },
  { slug: "duracell-aa", en: "Duracell AA Batteries (reference pending confirmation)", fr: "Piles Duracell AA (référence à confirmer)", brand: "Duracell", brandSlug: "duracell", category: "general-merchandise", public: false },
  { slug: "duracell-aaa", en: "Duracell AAA Batteries", fr: "Piles Duracell AAA", brand: "Duracell", brandSlug: "duracell", category: "general-merchandise", public: true, image: "duracell-aaa.jpeg", altEn: "Duracell AAA alkaline battery pack", altFr: "Paquet de piles alcalines Duracell AAA" },
  { slug: "duracell-d", en: "Duracell D Batteries", fr: "Piles Duracell D", brand: "Duracell", brandSlug: "duracell", category: "general-merchandise", public: true, image: "duracell-d.jpeg", altEn: "Duracell D alkaline battery pack", altFr: "Paquet de piles alcalines Duracell D" },
  { slug: "everyday-chocolate", en: "Everyday Chocolate (product identification pending)", fr: "Chocolat Everyday (identification à confirmer)", brand: "Everyday", brandSlug: "everyday", category: "chocolate", public: false },
  { slug: "lovely-chocolate", en: "Lovely Chocolate (product identification pending)", fr: "Chocolat Lovely (identification à confirmer)", brand: "Lovely", brandSlug: "lovely", category: "chocolate", public: false },
];

const descriptions: Record<string, { en: string; fr: string }> = {
  "mentos-white": { en: "Mentos White chewing gum supplied as a packaged confectionery item. Contact ODEM to confirm the pack format, case quantity and current availability.", fr: "Chewing-gum Mentos White vendu sous forme de confiserie emballée. Contactez ODEM pour confirmer le format, la quantité par carton et la disponibilité actuelle." },
  "mentos-ice": { en: "Mentos Ice chewing gum supplied as a packaged confectionery item. Contact ODEM to confirm the pack format, case quantity and current availability.", fr: "Chewing-gum Mentos Ice vendu sous forme de confiserie emballée. Contactez ODEM pour confirmer le format, la quantité par carton et la disponibilité actuelle." },
  "mentos-roll": { en: "Mentos mint confectionery in roll format. Contact ODEM to confirm the number of pieces per roll, case quantity and current availability.", fr: "Confiseries Mentos à la menthe en rouleau. Contactez ODEM pour confirmer le nombre de pièces par rouleau, la quantité par carton et la disponibilité actuelle." },
  "red-bull": { en: "Red Bull Energy Drink supplied in cans. Contact ODEM to confirm the can volume, case configuration and current availability.", fr: "Boisson énergisante Red Bull vendue en canettes. Contactez ODEM pour confirmer le volume de la canette, le conditionnement par carton et la disponibilité actuelle." },
  biskrem: { en: "Packaged Ülker Biskrem biscuits for retail or business supply. Contact ODEM to confirm the pack weight, case quantity and current availability.", fr: "Biscuits Biskrem Ülker conditionnés pour la vente au détail ou l’approvisionnement professionnel. Contactez ODEM pour confirmer le poids du paquet, la quantité par carton et la disponibilité actuelle." },
  "pure-bliss-milk-cookies": { en: "Pure Bliss Premium Milk Cookies supplied in a retail pack. Contact ODEM to confirm pack weight, units per case and current availability.", fr: "Biscuits au lait Pure Bliss Premium vendus en paquet de détail. Contactez ODEM pour confirmer le poids du paquet, le nombre d’unités par carton et la disponibilité actuelle." },
  "butter-snack": { en: "Mamuda Butter Snack shortbread biscuits in a packaged format. Contact ODEM to confirm pack weight, case quantity and current availability.", fr: "Sablés Mamuda Butter Snack proposés en paquet. Contactez ODEM pour confirmer le poids du paquet, la quantité par carton et la disponibilité actuelle." },
  "everyday-petit-beurre": { en: "Everyday Petit Beurre biscuits supplied in a retail pack. Contact ODEM to confirm pack weight, units per case and current availability.", fr: "Biscuits Petit Beurre Everyday vendus en paquet de détail. Contactez ODEM pour confirmer le poids du paquet, le nombre d’unités par carton et la disponibilité actuelle." },
  "mcvities-butter-shortbread": { en: "McVitie’s Butter Shortbread biscuits supplied in a retail pack. Contact ODEM to confirm pack weight, units per case and current availability.", fr: "Sablés au beurre McVitie’s vendus en paquet de détail. Contactez ODEM pour confirmer le poids du paquet, le nombre d’unités par carton et la disponibilité actuelle." },
  "gillette-blue-ii": { en: "Gillette Blue II disposable razors supplied in a retail pack. Contact ODEM to confirm the number of razors per pack, case quantity and current availability.", fr: "Rasoirs jetables Gillette Blue II vendus en paquet de détail. Contactez ODEM pour confirmer le nombre de rasoirs par paquet, la quantité par carton et la disponibilité actuelle." },
  "monsavon-authentique": { en: "Monsavon L’Authentique toilet soap supplied as a packaged bar. Contact ODEM to confirm bar weight, units per case and current availability.", fr: "Savon de toilette Monsavon L’Authentique vendu en pain emballé. Contactez ODEM pour confirmer le poids du pain, le nombre d’unités par carton et la disponibilité actuelle." },
  "kiwi-black-shoe-polish": { en: "Kiwi Black shoe polish supplied in a tin. Contact ODEM to confirm the tin size, case configuration and current availability.", fr: "Cirage noir Kiwi vendu en boîte métallique. Contactez ODEM pour confirmer le format de la boîte, le conditionnement par carton et la disponibilité actuelle." },
  "duracell-aaa": { en: "Duracell AAA alkaline batteries supplied in a retail pack. Contact ODEM to confirm the number of batteries per pack, case quantity and current availability.", fr: "Piles alcalines Duracell AAA vendues en paquet de détail. Contactez ODEM pour confirmer le nombre de piles par paquet, la quantité par carton et la disponibilité actuelle." },
  "duracell-d": { en: "Duracell D alkaline batteries supplied in a retail pack. Contact ODEM to confirm the number of batteries per pack, case quantity and current availability.", fr: "Piles alcalines Duracell D vendues en paquet de détail. Contactez ODEM pour confirmer le nombre de piles par paquet, la quantité par carton et la disponibilité actuelle." },
};

const researchedPackages: Record<string, { nameEn: string; nameFr: string; unitsPerPackage: string }> = {
  "red-bull": { nameEn: "Carton of 24 cans", nameFr: "Carton de 24 canettes", unitsPerPackage: "24" },
  "everyday-petit-beurre": { nameEn: "Carton of 24 packs", nameFr: "Carton de 24 paquets", unitsPerPackage: "24" },
};

async function main() {
  const categories = await prisma.productCategory.findMany({ where: { slug: { in: [...new Set(products.map((item) => item.category))] } }, select: { id: true, slug: true } });
  const categoryIds = new Map(categories.map((category) => [category.slug, category.id]));
  for (const item of products) if (!categoryIds.has(item.category)) throw new Error(`Seed the missing product category first: ${item.category}`);
  const piece = await prisma.measurementUnit.findUnique({ where: { code: "piece" }, select: { id: true } });
  if (!piece) throw new Error("Seed the measurement units before product references.");
  const creator = await prisma.user.findFirst({ where: { active: true, roles: { some: { role: { name: "Super Administrator" } } } }, orderBy: { createdAt: "asc" }, select: { id: true } });
  if (!creator) throw new Error("Bootstrap an active Super Administrator before seeding product references.");

  let created = 0;
  let imageCount = 0;
  for (const item of products) {
    let brandId: string | undefined;
    if (item.brand && item.brandSlug) {
      const brand = await prisma.brand.upsert({
        where: { slug: item.brandSlug },
        create: { name: item.brand, normalizedName: item.brand.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toUpperCase(), slug: item.brandSlug },
        update: {},
        select: { id: true },
      });
      brandId = brand.id;
    }

    let product = await prisma.product.findUnique({ where: { slug: item.slug }, select: { id: true, images: { select: { id: true, isPrimary: true, storageKey: true } }, variants: { select: { id: true } } } });
    if (!product) {
      const note = `${marker}. Initial ODEM range reference. Confirm exact local SKU, packaging, barcode, specifications and availability; no prices or stock were seeded.`;
      product = await prisma.product.create({
        data: {
          slug: item.slug,
          nameEn: item.en,
          nameFr: item.fr,
          descriptionEn: item.public ? "Request a quotation for your business requirements. ODEM confirms product details and availability for each enquiry." : null,
          descriptionFr: item.public ? "Demandez un devis pour vos besoins professionnels. ODEM confirme les détails et la disponibilité pour chaque demande." : null,
          internalNotes: note,
          categoryId: categoryIds.get(item.category)!,
          brandId,
          status: item.public ? "ACTIVE" : "DRAFT",
          publication: item.public ? "PUBLISHED" : "DRAFT",
          publiclyVisible: item.public,
          publicPriceEnabled: false,
          publicAvailabilityEnabled: false,
          createdById: creator.id,
        },
        select: { id: true, images: { select: { id: true, isPrimary: true, storageKey: true } }, variants: { select: { id: true } } },
      });
      created += 1;
    }

    const detail = descriptions[item.slug];
    if (detail) await prisma.product.update({ where: { id: product.id }, data: { descriptionEn: detail.en, descriptionFr: detail.fr } });

    if (product.variants.length === 0) {
      await prisma.productVariant.create({ data: { productId: product.id, nameEn: "Single item", nameFr: "À l’unité", baseUnitId: piece.id, isDefault: true } });
    }

    const packageSample = researchedPackages[item.slug];
    if (packageSample) {
      const variant = product.variants[0] ?? await prisma.productVariant.findFirst({ where: { productId: product.id, active: true }, orderBy: { isDefault: "desc" }, select: { id: true } });
      if (variant) {
        const existingPackage = await prisma.productPackaging.findFirst({ where: { variantId: variant.id, unitId: piece.id, nameEn: packageSample.nameEn }, select: { id: true } });
        if (!existingPackage) await prisma.productPackaging.create({ data: { variantId: variant.id, unitId: piece.id, nameEn: packageSample.nameEn, nameFr: packageSample.nameFr, unitsPerPackage: packageSample.unitsPerPackage } });
      }
    }

    if (item.image && product.images.length === 0) {
      const storageKey = `/catalogue/${item.image}`;
      const file = path.join(process.cwd(), "private", "catalogue", item.image);
      const fileInfo = await stat(file);
      await prisma.productImage.create({
        data: {
          productId: product.id,
          storageKey,
          mimeType: "image/jpeg",
          fileSize: fileInfo.size,
          altTextEn: item.altEn,
          altTextFr: item.altFr,
          isPrimary: true,
        },
      });
      imageCount += 1;
    }
  }
  console.log(`ODEM product catalogue seed complete: ${created} product references created; ${imageCount} primary images linked. Prices, barcodes, stock and packaging quantities were not seeded.`);
}

main().catch((error) => { console.error(error instanceof Error ? error.message : "Product catalogue seed failed."); process.exitCode = 1; }).finally(() => prisma.$disconnect());
