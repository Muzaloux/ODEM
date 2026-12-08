import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";
import { InventoryError } from "@/features/inventory/errors";
import { freezeDocumentIdentity, pdfResponse } from "./archive";
import { object } from "./commercial";
import { parseDocumentSettings, type DocumentLanguage } from "./config";
import { renderCorporatePdf, type CorporateDocument } from "./render";

export const exportPermissions: Record<string, string> = {
  purchases: "purchases.view", inventory: "inventory.view", sales: "invoices.view",
  finance: "finance.reports.view", expenses: "expenses.view", catalogue: "products.view", wholesale: "pricing.view",
};

type Report = { title: string; labels: string[]; rows: string[][]; note?: string; parties?: CorporateDocument["parties"]; totals?: CorporateDocument["totals"]; reference?: string; mark?: string };
const requireRecord = <T>(value: T | null): T => {
  if (!value) throw new InventoryError("DOCUMENT_NOT_FOUND", "Document not found.", 404);
  return value;
};
const money = (value: Prisma.Decimal, currency: string) => value.toFixed(2) + " " + currency;

export async function renderExport(report: Report, locale: DocumentLanguage, actor: string) {
  const fr = locale === "fr";
  const { company: rawCompany, documentTemplate } = await freezeDocumentIdentity(prisma, {});
  const settings = parseDocumentSettings(documentTemplate);
  const company = object(rawCompany);
  const fields = (...names: string[]) => names.map(name => typeof company[name] === "string" ? company[name] as string : "").filter(Boolean);
  const legal = ["niu", "rccm"].flatMap(key => fields(key).map(value => key.toUpperCase() + " " + value));
  // Use only the fields needed for this export; never include internal banking or purchase data by default.
  const pdf = await renderCorporatePdf({
    title: report.title.toUpperCase(), reference: report.reference ?? "",
    identity: { name: fields("registeredName")[0] ?? "ETS ODEM", details: fields("address", "telephone", "email", "websiteUrl"), legal, footer: fields("address", "email") },
    metadata: [new Intl.DateTimeFormat(fr ? "fr-FR" : "en-GB", { dateStyle: "medium", timeZone: "Africa/Douala" }).format(new Date())],
    parties: report.parties,
    table: { columns: report.labels.map((title, index) => ({ title, width: 100 / report.labels.length, right: index > 1 })), rows: report.rows },
    totals: report.totals,
    sections: report.note ? [{ title: fr ? "Détails" : "Details", text: report.note }] : [],
    mark: report.mark,
  }, settings, locale);
  await prisma.auditLog.create({ data: { userId: actor, action: "document.report_exported", entity: "DocumentExport", metadata: { title: report.title, locale, rows: report.rows.length } } });
  return pdfResponse(pdf, report.reference ?? "report", true);
}

export async function buildExport(kind: string, locale: DocumentLanguage, user: string, reference?: string): Promise<Report> {
  const fr = locale === "fr";
  const t = (en: string, french: string) => fr ? french : en;
  const date = (value: Date) => value.toLocaleDateString(fr ? "fr-FR" : "en-GB", { timeZone: "Africa/Douala" });
  const recent = t("Latest 500 entries in this export.", "500 dernières écritures dans cet export.");
  switch (kind) {
    case "purchases": {
      if (!reference) {
        const all = await hasPermission(user, "purchases.viewAll");
        const rows = await prisma.purchaseOrder.findMany({ where: all ? {} : { createdById: user }, take: 500, orderBy: { orderDate: "desc" }, select: { reference: true, status: true, orderDate: true, totalAmount: true, currency: true, supplier: { select: { registeredName: true } } } });
        return { title: t("Purchase order register", "Registre des bons de commande"), labels: [t("Reference", "Référence"), t("Supplier", "Fournisseur"), "Date", t("Status", "Statut"), "Total"], rows: rows.map(row => [row.reference, row.supplier.registeredName, date(row.orderDate), row.status, money(row.totalAmount, row.currency)]), note: recent };
      }
      const all = await hasPermission(user, "purchases.viewAll");
      const order = requireRecord(await prisma.purchaseOrder.findFirst({ where: { reference, ...(all ? {} : { createdById: user }) }, include: { supplier: { include: { addresses: { where: { active: true }, take: 1 } } }, warehouse: true, items: { include: { variant: { include: { product: true, baseUnit: true } }, packaging: true } } } }));
      const languageName = (item: { nameEn: string; nameFr: string | null }) => fr ? item.nameFr || item.nameEn : item.nameEn;
      return { title: t("Purchase order", "Bon de commande"), reference: order.reference, labels: [t("Item", "Article"), t("Packaging", "Conditionnement"), t("Qty", "Quantité"), t("Unit price", "Prix unitaire"), "Total"],
        rows: order.items.map(item => [languageName(item.variant.product), languageName(item.packaging ?? item.variant.baseUnit), item.quantity.toString(), money(item.unitPrice, order.currency), money(item.lineTotal, order.currency)]),
        parties: [{ title: t("Supplier", "Fournisseur"), text: [order.supplier.registeredName, order.supplier.addresses[0]?.address, order.supplier.addresses[0]?.city, order.supplier.addresses[0]?.region, order.supplier.addresses[0]?.country ?? order.supplier.country].filter(Boolean).join("\n") }, { title: t("Deliver to", "Livrer à"), text: order.warehouse.name }],
        totals: [{ title: t("Subtotal", "Sous-total"), value: money(order.subtotal, order.currency) }, { title: t("Taxes", "Taxes"), value: money(order.taxAmount, order.currency) },
          ...(order.additionalCharges.isZero() ? [] : [{ title: t("Additional charges", "Frais supplémentaires"), value: money(order.additionalCharges, order.currency) }]),
          { title: "Total", value: money(order.totalAmount, order.currency), major: true }],
        note: [order.paymentTerms, order.commercialTerms, order.expectedDeliveryAt && t("Expected delivery: ", "Livraison prévue : ") + date(order.expectedDeliveryAt)].filter(Boolean).join("\n"),
        mark: t("REFERENCE COPY · ", "COPIE DE CONSULTATION · ") + order.status,
      };
    }
    case "sales": {
      const rows = await prisma.commercialDocument.findMany({ where: { type: "INVOICE", status: "ISSUED" }, orderBy: { issuedAt: "desc" }, take: 500,
        select: { reference: true, issuedAt: true, createdAt: true, total: true, currency: true, customer: { select: { registeredName: true } } } });
      return { title: t("Issued sales invoices", "Factures de vente émises"), labels: [t("Reference", "Référence"), t("Customer", "Client"), "Date", "Total"], rows: rows.map(row => [row.reference, row.customer?.registeredName ?? "", date(row.issuedAt ?? row.createdAt), money(row.total, row.currency)]), note: recent };
    }
    case "inventory": {
      const rows = await prisma.inventoryBalance.findMany({ take: 500, orderBy: { updatedAt: "desc" },
        select: { onHandQuantity: true, reservedQuantity: true, warehouse: { select: { name: true } }, variant: { select: { sku: true, product: { select: { nameEn: true, nameFr: true } } } } } });
      return { title: t("Inventory balances", "État des stocks"), labels: [t("Item", "Article"), t("Warehouse", "Entrepôt"), t("On hand", "En stock"), t("Reserved", "Réservé")], rows: rows.map(row => [[row.variant.sku, fr ? row.variant.product.nameFr || row.variant.product.nameEn : row.variant.product.nameEn].filter(Boolean).join(" · "), row.warehouse.name, row.onHandQuantity.toString(), row.reservedQuantity.toString()]), note: recent };
    }
    case "finance": {
      const rows = await prisma.financialTransaction.findMany({ take: 500, orderBy: { occurredAt: "desc" }, select: { reference: true, occurredAt: true, direction: true, amount: true, currency: true, financialAccount: { select: { name: true } } } });
      return { title: t("Financial transaction register", "Registre des opérations financières"), labels: [t("Reference", "Référence"), t("Account", "Compte"), "Date", t("Amount", "Montant")], rows: rows.map(row => [row.reference, row.financialAccount.name, date(row.occurredAt), money(row.amount.mul(row.direction), row.currency)]), note: recent };
    }
    case "expenses": {
      const all = await hasPermission(user, "expenses.viewAll");
      const rows = await prisma.expense.findMany({ where: all ? {} : { createdById: user }, orderBy: { expenseDate: "desc" }, take: 500,
        select: { reference: true, description: true, expenseDate: true, amount: true, currency: true, status: true } });
      return { title: t("Expense register", "Registre des dépenses"), labels: [t("Reference", "Référence"), "Description", "Date", t("Status", "Statut"), t("Amount", "Montant")], rows: rows.map(row => [row.reference, row.description, date(row.expenseDate), row.status, money(row.amount, row.currency)]), note: recent };
    }
    case "catalogue":
    case "wholesale": {
      const priced = kind === "wholesale";
      const rows = await prisma.productVariant.findMany({ where: { active: true, product: { status: "ACTIVE", publication: "PUBLISHED", publiclyVisible: true } },
        orderBy: [{ product: { nameEn: "asc" } }, { id: "asc" }], take: 500, select: {
          sku: true, nameEn: true, nameFr: true,
          product: { select: { nameEn: true, nameFr: true, descriptionEn: true, descriptionFr: true } },
          packagings: { where: { active: true }, select: { nameEn: true, nameFr: true, unitsPerPackage: true } },
          prices: { where: { id: priced ? undefined : { in: [] }, type: "WHOLESALE", packagingId: null, effectiveFrom: { lte: new Date() }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }, orderBy: { effectiveFrom: "desc" }, take: 1 },
        } });
      return { title: priced ? t("Wholesale price list", "Tarifs de gros") : t("Product catalogue", "Catalogue de produits"),
        labels: [t("Reference", "Référence"), t("Product", "Produit"), t("Packaging", "Conditionnement"), ...(priced ? [t("Wholesale · base unit", "Gros · unité de base")] : [])],
        rows: rows.map(row => [row.sku ?? "", [fr ? row.product.nameFr || row.product.nameEn : row.product.nameEn, fr ? row.nameFr : row.nameEn, fr ? row.product.descriptionFr || row.product.descriptionEn : row.product.descriptionEn].filter(Boolean).join("\n"), row.packagings.map(item => `${fr ? item.nameFr : item.nameEn} × ${item.unitsPerPackage}`).join("\n"), ...(priced ? [row.prices[0] ? money(row.prices[0].amount, row.prices[0].currency) + "\n" + t("Minimum: ", "Minimum : ") + row.prices[0].minimumQuantity : ""] : [])]),
        note: t("Up to 500 published product variants in this export.", "Jusqu’à 500 variantes publiées dans cet export."),
      };
    }
    default: throw new InventoryError("DOCUMENT_NOT_FOUND", "Export not found.", 404);
  }
}

export async function customerStatement(customerId: string, locale: DocumentLanguage, actor: string) {
  const fr = locale === "fr";
  const [customer, entries] = await Promise.all([
    prisma.customer.findUnique({ where: { id: customerId }, select: { registeredName: true, reference: true } }),
    prisma.customerAccountEntry.findMany({ where: { customerId }, orderBy: [{ occurredAt: "asc" }, { id: "asc" }], select: {
      occurredAt: true, sourceType: true, direction: true, amount: true, currency: true, document: { select: { reference: true } },
    } }),
  ]);
  requireRecord(customer);
  const balances = new Map<string, Prisma.Decimal>();
  const rows = entries.map(entry => {
    const signed = entry.amount.mul(entry.direction);
    const balance = (balances.get(entry.currency) ?? new Prisma.Decimal(0)).add(signed);
    balances.set(entry.currency, balance);
    return [entry.occurredAt.toLocaleDateString(fr ? "fr-FR" : "en-GB", { timeZone: "Africa/Douala" }), entry.document?.reference ?? entry.sourceType.replaceAll("_", " "), money(signed, entry.currency), money(balance, entry.currency)];
  });
  return renderExport({
    title: fr ? "Relevé de compte client" : "Customer account statement", reference: customer?.reference,
    labels: ["Date", fr ? "Référence" : "Reference", fr ? "Montant" : "Amount", fr ? "Solde" : "Balance"], rows,
    parties: [{ title: fr ? "Client" : "Customer", text: customer?.registeredName ?? "" }],
    totals: [...balances].map(([currency, balance]) => ({ title: fr ? "Solde de clôture" : "Closing balance", value: money(balance, currency), major: true })),
  }, locale, actor);
}
