import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import sharp from "sharp";
import { InventoryError } from "@/features/inventory/errors";
import { freezeDocumentIdentity, pdfResponse } from "./archive";
import { object } from "./commercial";
import { parseDocumentSettings, type DocumentLanguage } from "./config";
import { renderCorporatePdf, type CorporateDocument, type DocumentPhoto } from "./render";

export const exportPermissions: Record<string, string> = {
  purchases: "purchases.view", inventory: "inventory.view", sales: "invoices.view",
  finance: "finance.reports.view", expenses: "expenses.view", catalogue: "products.view", wholesale: "pricing.view",
  "supplier-statement": "payables.view", "stock-reception": "inventory.movements.view",
  "stock-transfer": "inventory.movements.view", "stock-adjustment": "inventory.movements.view",
};

type Report = { title: string; labels: string[]; rows: string[][]; note?: string; parties?: CorporateDocument["parties"]; totals?: CorporateDocument["totals"]; reference?: string; mark?: string; occurredAt?: string; photos?: (DocumentPhoto | undefined)[] };
const requireRecord = <T>(value: T | null): T => {
  if (!value) throw new InventoryError("DOCUMENT_NOT_FOUND", "Document not found.", 404);
  return value;
};
const money = (value: Prisma.Decimal, currency: string) => value.toFixed(2) + " " + currency;

const maxPhotoSize = 350 * 1024;
async function cataloguePhoto(key: string): Promise<DocumentPhoto | undefined> {
  const match = /^\/catalogue\/([a-z0-9-]+\.(jpe?g|png|webp))$/i.exec(key);
  if (!match) return;
  const [, filename, extension] = match;
  let bytes: Uint8Array;
  try { bytes = await readFile(resolve(process.cwd(), "private/catalogue", filename)); }
  catch {
    try {
      const { data } = await createAdminClient().storage.from("catalogue").download(filename);
      if (!data || data.size > maxPhotoSize) return;
      bytes = new Uint8Array(await data.arrayBuffer());
    } catch { return; }
  }
  if (extension.toLowerCase() === "webp") {
    try {
      bytes = new Uint8Array(await sharp(bytes).resize({ width: 900, height: 900, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78 }).toBuffer());
    } catch { return; }
  }
  if (bytes.byteLength <= maxPhotoSize) return { key, bytes, format: extension.toLowerCase() === "png" ? "png" : "jpeg" };
}

function statementBalances(
  entries: { date: Date; reference: string; label?: string; amount: Prisma.Decimal; currency: string }[],
  formatDate: (value: Date) => string,
  closingBalance: string,
) {
  const balances = new Map<string, Prisma.Decimal>();
  const rows = entries.map(entry => {
    const balance = (balances.get(entry.currency) ?? new Prisma.Decimal(0)).add(entry.amount);
    balances.set(entry.currency, balance);
    return [formatDate(entry.date), entry.reference, ...(entry.label === undefined ? [] : [entry.label]), money(entry.amount, entry.currency), money(balance, entry.currency)];
  });
  const totals = [...balances].map(([currency, balance]) => ({ title: closingBalance, value: money(balance, currency), major: true }));
  return { rows, totals };
}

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
    metadata: [report.occurredAt ?? new Intl.DateTimeFormat(fr ? "fr-FR" : "en-GB", { dateStyle: "medium", timeZone: "Africa/Douala" }).format(new Date())],
    parties: report.parties,
    table: {
      columns: report.labels.map((title, index) => ({
        title, width: report.photos ? [15, 18, 41, 26][index] : 100 / report.labels.length, right: !report.photos && index > 1,
      })), rows: report.rows, photos: report.photos,
    },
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
  const localName = (row: { nameEn: string; nameFr: string | null }) => fr ? row.nameFr || row.nameEn : row.nameEn;
  const productName = (variant: { sku: string | null; product: { nameEn: string; nameFr: string | null } }) => [variant.sku, localName(variant.product)].filter(Boolean).join(" · ");
  const referenceCopy = t("REFERENCE COPY", "COPIE DE CONSULTATION");
  switch (kind) {
    case "supplier-statement": {
      if (!reference) throw new InventoryError("DOCUMENT_REFERENCE_REQUIRED", "Choose a supplier reference.");
      const all = await hasPermission(user, "suppliers.viewAll");
      const supplier = requireRecord(await prisma.supplier.findFirst({ where: { reference, ...(all ? {} : { assignedToId: user }) }, select: { id: true, reference: true, registeredName: true } }));
      const [opening, invoices, payments] = await Promise.all([
        prisma.supplierOpeningBalance.findMany({ where: { supplierId: supplier.id, status: "APPROVED" }, select: { reference: true, effectiveAt: true, amount: true, direction: true, currency: true } }),
        prisma.supplierInvoice.findMany({ where: { supplierId: supplier.id, status: { in: ["APPROVED", "PARTIALLY_PAID", "PAID"] } }, select: { reference: true, invoiceDate: true, totalAmount: true, currency: true } }),
        prisma.supplierPayment.findMany({ where: { supplierId: supplier.id, status: "APPROVED" }, select: { reference: true, paymentDate: true, amount: true, currency: true } }),
      ]);
      const entries = [
        ...opening.map(row => ({ ...row, date: row.effectiveAt, amount: row.amount.mul(row.direction), label: t("Opening balance", "Solde d’ouverture"), order: 0 })),
        ...invoices.map(row => ({ ...row, date: row.invoiceDate, amount: row.totalAmount, label: t("Supplier invoice", "Facture fournisseur"), order: 1 })),
        ...payments.map(row => ({ ...row, date: row.paymentDate, amount: row.amount.neg(), label: t("Payment", "Paiement"), order: 2 })),
      ].sort((a, b) => a.date.getTime() - b.date.getTime() || a.order - b.order || a.reference.localeCompare(b.reference));
      return {
        title: t("Supplier account statement", "Relevé de compte fournisseur"), reference: supplier.reference,
        labels: ["Date", t("Reference", "Référence"), t("Transaction", "Opération"), t("Amount", "Montant"), t("Balance", "Solde")],
        parties: [{ title: t("Supplier", "Fournisseur"), text: supplier.registeredName }],
        ...statementBalances(entries, date, t("Closing balance", "Solde de clôture")),
      };
    }
    case "stock-reception": {
      if (!reference) throw new InventoryError("DOCUMENT_REFERENCE_REQUIRED", "Enter a stock reception reference.");
      const receipt = await prisma.goodsReceipt.findUnique({ where: { reference }, include: {
        supplier: { select: { registeredName: true } }, warehouse: { select: { name: true } }, purchaseOrder: { select: { reference: true } },
        items: { orderBy: { id: "asc" }, include: { variant: { include: { product: true, baseUnit: true } }, packaging: true, stockMovement: { select: { batch: { select: { lotNumber: true } } } } } },
      } });
      if (receipt) return {
        title: t("Goods reception", "Bon de réception"), reference, occurredAt: date(receipt.receivedAt), mark: referenceCopy,
        parties: [{ title: t("Supplier", "Fournisseur"), text: receipt.supplier.registeredName }, { title: t("Warehouse", "Entrepôt"), text: receipt.warehouse.name }],
        labels: [t("Item", "Article"), t("Packaging / lot", "Conditionnement / lot"), t("Received", "Reçu"), t("Accepted", "Accepté"), t("Rejected", "Refusé")],
        rows: receipt.items.map(item => [productName(item.variant), [localName(item.packaging ?? item.variant.baseUnit), item.stockMovement?.batch?.lotNumber].filter(Boolean).join("\n"), item.receivedQuantity.toString(), item.acceptedQuantity.toString(), item.rejectedQuantity.toString()]),
        note: [receipt.purchaseOrder?.reference, receipt.supplierDeliveryReference, receipt.notes, ...receipt.items.flatMap(item => item.rejectionReason ? [productName(item.variant) + " · " + item.rejectionReason] : [])].filter(Boolean).join("\n"),
      };
      const moves = await prisma.stockMovement.findMany({ where: { referenceType: "RECEPTION", referenceId: reference, type: "GOODS_RECEIVED" }, orderBy: { movementRef: "asc" }, include: { variant: { include: { product: true } }, warehouse: { select: { name: true } }, batch: { select: { lotNumber: true } } } });
      const initial = requireRecord(moves[0] ?? null);
      return {
        title: t("Stock reception", "Bon de réception"), reference, occurredAt: date(initial.occurredAt), mark: referenceCopy,
        parties: [{ title: t("Warehouse", "Entrepôt"), text: initial.warehouse.name }],
        labels: [t("Item", "Article"), t("Packaging", "Conditionnement"), t("Lot", "Lot"), t("Received", "Reçu")],
        rows: moves.map(move => [productName(move.variant), move.unitNameSnapshot, move.batch?.lotNumber ?? "", move.enteredQuantity.toString()]), note: initial.reason ?? undefined,
      };
    }
    case "stock-transfer": {
      if (!reference) throw new InventoryError("DOCUMENT_REFERENCE_REQUIRED", "Enter a stock transfer reference.");
      const transfer = requireRecord(await prisma.stockTransfer.findUnique({ where: { reference, status: "COMPLETED" }, include: {
        sourceWarehouse: { select: { name: true } }, destinationWarehouse: { select: { name: true } },
        items: { orderBy: { id: "asc" }, include: { variant: { include: { product: true } }, batch: { select: { lotNumber: true } }, packaging: { select: { nameEn: true, nameFr: true } } } },
      } }));
      return {
        title: t("Stock transfer", "Bon de transfert"), reference, occurredAt: date(transfer.completedAt ?? transfer.createdAt), mark: referenceCopy,
        parties: [{ title: t("From warehouse", "Entrepôt de départ"), text: transfer.sourceWarehouse.name }, { title: t("To warehouse", "Entrepôt de destination"), text: transfer.destinationWarehouse.name }],
        labels: [t("Item", "Article"), t("Packaging", "Conditionnement"), t("Lot", "Lot"), t("Quantity", "Quantité")],
        rows: transfer.items.map(item => [productName(item.variant), item.packaging ? localName(item.packaging) : item.unitNameSnapshot, item.batch?.lotNumber ?? "", item.enteredQuantity.toString()]), note: transfer.notes ?? undefined,
      };
    }
    case "stock-adjustment": {
      if (!reference) throw new InventoryError("DOCUMENT_REFERENCE_REQUIRED", "Enter a stock adjustment reference.");
      const adjustment = requireRecord(await prisma.stockAdjustment.findUnique({ where: { reference, status: "CONFIRMED" }, include: {
        warehouse: { select: { name: true } }, items: { orderBy: { id: "asc" }, include: { variant: { include: { product: true } }, batch: { select: { lotNumber: true } }, packaging: { select: { nameEn: true, nameFr: true } } } },
      } }));
      return {
        title: t("Stock adjustment", "Ajustement de stock"), reference, occurredAt: date(adjustment.confirmedAt ?? adjustment.createdAt), mark: referenceCopy,
        parties: [{ title: t("Warehouse", "Entrepôt"), text: adjustment.warehouse.name }],
        labels: [t("Item / lot", "Article / lot"), t("Packaging", "Conditionnement"), t("Expected", "Attendu"), t("Counted", "Compté"), t("Conversion factor", "Facteur de conversion")],
        rows: adjustment.items.map(item => [
          [productName(item.variant), item.batch?.lotNumber].filter(Boolean).join("\n"), item.packaging ? localName(item.packaging) : "",
          item.expectedQuantity.toString(), item.countedQuantity.toString(), item.conversionFactorSnapshot.toString(),
        ]), note: [adjustment.reason, ...adjustment.items.map(item => productName(item.variant) + " · " + item.reason)].join("\n"),
      };
    }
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
      const now = new Date();
      const rows = await prisma.productVariant.findMany({ where: { active: true, product: { status: "ACTIVE", publication: "PUBLISHED", publiclyVisible: true } },
        orderBy: [{ product: { category: { nameEn: "asc" } } }, { product: { nameEn: "asc" } }, { id: "asc" }], take: 500, select: {
          sku: true, nameEn: true, nameFr: true,
          product: { select: {
            nameEn: true, nameFr: true, descriptionEn: true, descriptionFr: true, category: { select: { nameEn: true, nameFr: true } },
            images: { where: { reuseStatus: "PERMITTED", mimeType: { in: ["image/jpeg", "image/png", "image/webp"] }, fileSize: { lte: maxPhotoSize } }, orderBy: [{ isPrimary: "desc" }, { imageType: "asc" }, { sortOrder: "asc" }], take: 1, select: { storageKey: true } },
          } },
          packagings: { where: { active: true }, select: { nameEn: true, nameFr: true, unitsPerPackage: true } },
          prices: { where: { id: priced ? undefined : { in: [] }, type: "WHOLESALE", packagingId: null, effectiveFrom: { lte: now }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }, orderBy: { effectiveFrom: "desc" }, take: 1 },
        } });
      const photosByKey = new Map<string, DocumentPhoto>();
      if (!priced) {
        const keys = [...new Set(rows.flatMap(row => row.product.images.map(image => image.storageKey)))].slice(0, 32);
        let embeddedBytes = 0;
        for (let start = 0; start < keys.length; start += 8) {
          const batch = await Promise.all(keys.slice(start, start + 8).map(cataloguePhoto));
          for (const photo of batch) if (photo && embeddedBytes + photo.bytes.byteLength <= 2 * 1024 * 1024) {
            embeddedBytes += photo.bytes.byteLength;
            photosByKey.set(photo.key, photo);
          }
        }
      }
      const photoColumn = photosByKey.size > 0;
      return { title: priced ? t("Wholesale price list", "Tarifs de gros") : t("Product catalogue", "Catalogue de produits"),
        labels: [...(photoColumn ? ["Photo"] : []), t("Reference", "Référence"), t("Product", "Produit"), t("Packaging", "Conditionnement"), ...(priced ? [t("Wholesale · base unit", "Gros · unité de base")] : [])],
        rows: rows.map(row => [
          ...(photoColumn ? [""] : []), row.sku ?? "",
          [localName(row.product.category), localName(row.product), fr ? row.nameFr : row.nameEn, fr ? row.product.descriptionFr || row.product.descriptionEn : row.product.descriptionEn].filter(Boolean).join("\n"),
          row.packagings.map(item => `${localName(item)} × ${item.unitsPerPackage}`).join("\n"),
          ...(priced ? [row.prices[0] ? money(row.prices[0].amount, row.prices[0].currency) + "\n" + t("Minimum: ", "Minimum : ") + row.prices[0].minimumQuantity : ""] : []),
        ]),
        photos: photoColumn ? rows.map(row => photosByKey.get(row.product.images[0]?.storageKey)) : undefined,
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
  const ledger = entries.map(entry => ({ date: entry.occurredAt, reference: entry.document?.reference ?? entry.sourceType.replaceAll("_", " "), amount: entry.amount.mul(entry.direction), currency: entry.currency }));
  return renderExport({
    title: fr ? "Relevé de compte client" : "Customer account statement", reference: customer?.reference,
    labels: ["Date", fr ? "Référence" : "Reference", fr ? "Montant" : "Amount", fr ? "Solde" : "Balance"],
    parties: [{ title: fr ? "Client" : "Customer", text: customer?.registeredName ?? "" }],
    ...statementBalances(ledger, date => date.toLocaleDateString(fr ? "fr-FR" : "en-GB", { timeZone: "Africa/Douala" }), fr ? "Solde de clôture" : "Closing balance"),
  }, locale, actor);
}
