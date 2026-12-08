import type { DocumentLanguage, DocumentSettings } from "./config";
import type { CorporateDocument } from "./render";

export function specimen(type: string, language: DocumentLanguage, settings: DocumentSettings, length = 3, identity?: CorporateDocument["identity"]): CorporateDocument {
  const fr = language === "fr";
  const t = (en: string, french: string) => fr ? french : en;
  const titles: Record<string, string> = {
    invoice: t("INVOICE", "FACTURE"), quote: t("QUOTATION", "DEVIS"), "sales-order": t("SALES ORDER", "COMMANDE CLIENT"),
    "credit-note": t("CREDIT NOTE", "FACTURE D’AVOIR"), delivery: t("DELIVERY NOTE", "BON DE LIVRAISON"),
    receipt: t("PAYMENT RECEIPT", "REÇU DE PAIEMENT"), proforma: t("PRO FORMA INVOICE", "FACTURE PRO FORMA"),
    purchase: t("PURCHASE ORDER", "BON DE COMMANDE"), statement: t("ACCOUNT STATEMENT", "RELEVÉ DE COMPTE"),
    letter: t("CORPORATE LETTER", "COURRIER"),
  };
  const noPrices = ["delivery", "letter"].includes(type);
  return {
    title: titles[type] ?? titles.invoice,
    reference: "ODEM-XXXXXX",
    identity: identity ?? { name: "ETS ODEM", details: [], legal: [], footer: [] },
    metadata: [t("Issue date", "Date d’émission") + " · __________________"],
    parties: [{ title: t("Recipient", "Destinataire"), text: t("Customer name\nCustomer address", "Nom du client\nAdresse du client") }],
    table: type === "letter" ? undefined : {
      columns: [
        { title: "N°", width: 8 }, { title: t("Reference", "Référence"), width: 14 },
        { title: t("Description", "Désignation"), width: noPrices ? 43 : 29 },
        { title: t("Packaging", "Conditionnement"), width: noPrices ? 23 : 17 },
        { title: t("Qty", "Qté"), width: 12, right: true },
        ...(!noPrices ? [{ title: t("Amount", "Montant"), width: 20, right: true }] : []),
      ],
      rows: Array.from({ length }, (_, i) => [String(i + 1), `EX-${i + 1}`,
        t("Product description", "Désignation du produit"),
        "—", "—", ...(!noPrices ? ["— XAF"] : [])]),
    },
    totals: noPrices ? [] : [{ title: "Total", value: "— XAF", major: true }],
    sections: type === "letter" ? [{ title: t("Subject", "Objet"), text: "____________________________" }] : [],
    signature: settings.includeSignature || type === "delivery" || type === "letter" ? t("Authorized signature", "Signature autorisée") : undefined,
  };
}
