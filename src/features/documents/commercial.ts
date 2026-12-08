import type { CommercialDocument } from "@/generated/prisma/client";
import { amountInWords } from "./amount-in-words";
import { parseDocumentSettings, type DocumentLanguage } from "./config";
import type { CorporateDocument, DocumentTable } from "./render";

export function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function field(record: Record<string, unknown>, key: string) {
  return typeof record[key] === "string" ? record[key].trim() : "";
}
function fields(record: Record<string, unknown>, ...keys: string[]) { return keys.map(key => field(record, key)).filter(Boolean); }
function join(values: string[], separator = " · ") { return values.filter(Boolean).join(separator); }

export const documentTitles = {
  INVOICE: ["Invoice", "Facture"], PROFORMA: ["Pro forma invoice", "Facture pro forma"],
  QUOTATION: ["Quotation", "Devis"], SALES_ORDER: ["Sales order", "Commande client"],
  DELIVERY_NOTE: ["Delivery note", "Bon de livraison"], PAYMENT_RECEIPT: ["Payment receipt", "Reçu de paiement"],
  CREDIT_NOTE: ["Credit note", "Facture d’avoir"], CUSTOMER_STATEMENT: ["Customer statement", "Relevé de compte client"],
} as const;

export function officialDocument(doc: Pick<CommercialDocument, "type" | "status" | "issuedAt">) {
  if (doc.type === "DELIVERY_NOTE") return ["DISPATCHED", "DELIVERED"].includes(doc.status);
  if (doc.type === "PAYMENT_RECEIPT") return doc.status === "CONFIRMED";
  return doc.status === "ISSUED" || (doc.type === "QUOTATION" && doc.status === "ACCEPTED");
}

function address(value: unknown) {
  if (typeof value === "string") return value;
  const data = object(value);
  return join(fields(data, "streetAddress", "neighborhood", "city", "region", "country"), ", ");
}

export function corporateIdentity(value: unknown, language: DocumentLanguage, footerExtra = "") {
  const company = object(value);
  const label = (en: string, french: string) => language === "fr" ? french : en;
  const registeredName = field(company, "registeredName") || "ETS ODEM";
  const tradingName = field(company, "tradingName");
  const phoneAndEmail = join(fields(company, "telephone", "email"));
  const legal = [
    field(company, "niu") && "NIU " + field(company, "niu"),
    field(company, "rccm") && "RCCM " + field(company, "rccm"),
    field(company, "legalStructure"),
  ].filter(Boolean);
  return {
    name: registeredName,
    details: [
      tradingName && tradingName !== registeredName ? label("Trading as: ", "Nom commercial : ") + tradingName : "",
      field(company, "address"),
      phoneAndEmail,
      field(company, "websiteUrl"),
      field(company, "generalManager") && label("Managing Director: ", "Gérante : ") + field(company, "generalManager"),
    ].filter(Boolean),
    legal,
    footer: [field(company, "address"), phoneAndEmail, field(company, "websiteUrl"), footerExtra].filter(Boolean),
  };
}

export function commercialModel(
  doc: Pick<CommercialDocument, "type" | "reference" | "status" | "createdAt" | "issuedAt" | "dueAt" | "validUntil" | "snapshot" | "lines" | "subtotal" | "discountTotal" | "taxTotal" | "total" | "currency" | "notes">,
  language: DocumentLanguage,
  specimen = false,
) {
  const fr = language === "fr";
  const label = (en: string, french: string) => fr ? french : en;
  const snapshot = object(doc.snapshot);
  const company = object(snapshot.company);
  const customer = object(snapshot.customer);
  const receipt = object(snapshot.receipt);
  const delivery = doc.type === "DELIVERY_NOTE";
  const payment = doc.type === "PAYMENT_RECEIPT";
  const settings = parseDocumentSettings(snapshot.documentTemplate);
  const date = (value: Date | string | null) => {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.valueOf()) ? "" : date.toLocaleDateString(fr ? "fr-FR" : "en-GB", { timeZone: "Africa/Douala" });
  };
  const number = new Intl.NumberFormat(fr ? "fr-FR" : "en-GB");
  function money(value: unknown) {
    const raw = String(value ?? "");
    const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(raw);
    if (!match) return "";
    const fraction = (match[3] ?? "").replace(/0+$/, "");
    return match[1] + number.format(BigInt(match[2])) + (fraction ? label(".", ",") + fraction : "") + " " + doc.currency;
  }
  const client = field(customer, "registeredName") || field(customer, "tradingName") || field(snapshot, "customerName");
  const clientBilling = address(customer.billingAddress) || address(customer.address);
  const clientDelivery = address(customer.deliveryAddress);
  const registration = join([field(customer, "niu") && "NIU " + field(customer, "niu"), field(customer, "rccm") && "RCCM " + field(customer, "rccm")]);
  const recipient = [client, clientBilling, join([field(customer, "primaryContactName") || field(customer, "contact"), ...fields(customer, "telephone", "email")]),
    registration, field(customer, "reference") && label("Customer ref. ", "Réf. client ") + field(customer, "reference")].filter(Boolean).join("\n");
  const related = field(snapshot, "relatedReference") || field(snapshot, "orderReference");
  const notes = [doc.notes, !delivery && !payment && (fr ? settings.paymentFr : settings.paymentEn)].filter(Boolean).join("\n\n");
  const items = Array.isArray(doc.lines) ? doc.lines.map(object) : [];
  const words = amountInWords(doc.total.toFixed(2), doc.currency, language);
  let table: DocumentTable | undefined;
  if (payment && items.some(item => field(item, "invoiceReference"))) {
    table = { columns: [{ title: label("Invoice allocated", "Facture affectée"), width: 66 }, { title: label("Amount", "Montant"), width: 34, right: true }],
      rows: items.filter(item => field(item, "invoiceReference")).map(item => [field(item, "invoiceReference"), money(item.amount)]) };
  } else if (!payment && items.length) {
    const discount = items.some(line => Boolean(field(line, "discountAmount")));
    const columns = [
      { title: label("No.", "N°"), width: 5 }, { title: label("Reference", "Référence"), width: 13 },
      { title: label("Description", "Désignation"), width: delivery ? 48 : discount ? 19 : 28 },
      { title: label("Packaging", "Conditionnement"), width: delivery ? 20 : 17 },
      { title: label("Qty", "Qté"), width: delivery ? 14 : 9, right: true },
      ...(!delivery ? [{ title: label("Unit price", "Prix unitaire"), width: 14, right: true },
        ...(discount ? [{ title: label("Discount", "Remise"), width: 9, right: true }] : []),
        { title: label("Net amount", "Montant HT"), width: 14, right: true }] : []),
    ];
    table = { columns, rows: items.map((item, index) => {
      const descr = fr ? field(item, "productNameFr") || field(item, "productName") : field(item, "productName");
      const variant = (fr && field(item, "variantNameFr")) || field(item, "variantName");
      const pack = (fr && field(item, "packagingNameFr")) || field(item, "packagingName");
      const delivered = field(item, "deliveredQuantity");
      return [String(index + 1), field(item, "sku"), join([descr || field(item, "description"), variant]),
        delivery && !delivered ? label("Base units", "Unités de base") : pack,
        delivery ? delivered || field(item, "baseQuantity") : field(item, "quantity"),
        ...(!delivery ? [money(item.unitPrice), ...(discount ? [money(item.discountAmount)] : []), money(item.lineSubtotal)] : [])];
    }) };
  }
  const statusMark = doc.status === "DRAFT" ? label("DRAFT · FOR REVIEW", "BROUILLON · POUR VALIDATION") : "";
  const referenceDate = doc.issuedAt ?? (doc.status === "DRAFT" ? null : doc.createdAt);
  const model: CorporateDocument = {
    title: documentTitles[doc.type][fr ? 1 : 0].toUpperCase(),
    reference: doc.reference,
    identity: corporateIdentity(company, language, settings.footer),
    metadata: [
      referenceDate && label("Issued ", "Émis le ") + date(referenceDate),
      doc.dueAt && label("Due ", "Échéance ") + date(doc.dueAt),
      doc.validUntil && label("Valid until ", "Valable jusqu’au ") + date(doc.validUntil),
      related && label("Related ref. ", "Réf. liée ") + related,
      field(snapshot, "purchaseOrderReference") && label("Customer PO ", "Commande client ") + field(snapshot, "purchaseOrderReference"),
    ].filter((value): value is string => Boolean(value)),
    parties: [
      ...(recipient ? [{ title: delivery ? label("Recipient", "Destinataire") : label("Bill to", "Facturé à"), text: recipient }] : []),
      ...(clientDelivery && clientDelivery !== clientBilling ? [{ title: label("Deliver to", "Livrer à"), text: clientDelivery }] : []),
      ...(payment ? [{ title: label("Payment details", "Détails du paiement"), text: join([field(receipt, "paymentReference"), field(receipt, "externalReference"), field(receipt, "method").replaceAll("_", " "), date(field(receipt, "receivedAt"))]) }] : []),
    ].filter(item => item.text),
    table,
    totals: delivery ? [] : [
      ...(!payment ? [
        { title: label("Subtotal", "Total HT"), value: money(doc.subtotal) },
        ...(!doc.discountTotal.isZero() ? [{ title: label("Discount", "Remise"), value: money(doc.discountTotal) }] : []),
        { title: label("Tax", "Taxes"), value: money(doc.taxTotal) },
      ] : []),
      { title: payment ? label("Amount received", "Montant reçu") : label("Grand total", "Total TTC"), value: money(doc.total), major: true },
    ],
    sections: [
      ...(!delivery && words ? [{ title: label("Amount in words", "Montant en lettres"), text: words }] : []),
      ...(notes ? [{ title: label("Terms and instructions", "Conditions et instructions"), text: notes }] : []),
      ...(delivery && field(object(snapshot.warehouse), "name") ? [{ title: label("Dispatch warehouse", "Entrepôt d’expédition"), text: field(object(snapshot.warehouse), "name") }] : []),
    ],
    signature: delivery ? label("Recipient acknowledgment", "Visa du destinataire") : settings.includeSignature ? settings.signatory || label("Authorized signature", "Signature autorisée") : undefined,
    mark: specimen ? label("SPECIMEN · NOT VALID FOR PAYMENT", "SPÉCIMEN · NON VALABLE POUR PAIEMENT") : statusMark,
  };
  return { model, settings };
}
