export type WholesaleMarketEstimate = {
  amount: string;
  currency: "XAF";
  unitsPerPackage: string;
  packageEn: string;
  packageFr: string;
  sourceLabel: string;
  sourceUrl: string;
};

// Market references are presentation-only. They never enter ProductPrice or quote calculations.
export const wholesaleMarketEstimates: Record<string, WholesaleMarketEstimate> = {
  "red-bull": {
    amount: "20500",
    currency: "XAF",
    unitsPerPackage: "24",
    packageEn: "Carton of 24 cans",
    packageFr: "Carton de 24 canettes",
    sourceLabel: "Sanaga CM · Douala / Yaoundé",
    sourceUrl: "https://sanagacm.com/produit/palette-de-boisson-energissante-sans-alcool-red-bull-250cl-x-24/",
  },
  "everyday-petit-beurre": {
    amount: "25000",
    currency: "XAF",
    unitsPerPackage: "24",
    packageEn: "Carton of 24 packs",
    packageFr: "Carton de 24 paquets",
    sourceLabel: "Sama Grossiste · regional reference",
    sourceUrl: "https://samagrossiste.net/produit/carton-biscuits-petit-beurre-24pies/",
  },
};
