import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { Prisma } from "@/generated/prisma/client";
import { amountInWords } from "./amount-in-words";
import { commercialModel, officialDocument } from "./commercial";
import { parseDocumentSettings } from "./config";
import { renderCorporatePdf } from "./render";
import { specimen } from "./specimen";

describe("corporate PDF documents", () => {
  it("expresses French irregular numbers and currency without rounding the stored amount", () => {
    expect(amountInWords("315000.00", "XAF", "fr")).toBe("trois cent quinze mille francs CFA");
    expect(amountInWords("81000.25", "XAF", "fr")).toBe("quatre-vingt-un mille francs CFA et vingt-cinq centimes");
    expect(amountInWords("2000000.00", "XAF", "fr")).toBe("deux millions de francs CFA");
    expect(amountInWords("101.01", "XAF", "en")).toBe("one hundred and one CFA francs and one cent");
    expect(amountInWords("9007199254740993.00", "XAF", "en")).toContain("nine quadrillion");
  });

  it("keeps delivery prices out of the model and uses delivered quantity", () => {
    const date = new Date("2026-12-08T12:00:00Z");
    const doc = {
      type: "DELIVERY_NOTE" as const, status: "DISPATCHED" as const, reference: "DN-EXAMPLE",
      snapshot: { company: { registeredName: "ETS ODEM", niu: "SPECIMEN", rccm: "SPECIMEN" }, warehouse: { name: "Warehouse" } },
      lines: [{ productName: "Colis", quantity: "12", deliveredQuantity: "3", packagingName: "Carton", unitPrice: "999", lineSubtotal: "999" }],
      subtotal: new Prisma.Decimal(0), discountTotal: new Prisma.Decimal(0), taxTotal: new Prisma.Decimal(0), total: new Prisma.Decimal(0), currency: "XAF", notes: null,
      createdAt: date, issuedAt: date, validUntil: null, dueAt: null,
    };
    const { model } = commercialModel(doc, "fr");
    expect(model.table?.rows[0]).toEqual(["1", "", "Colis", "Carton", "3"]);
    expect(model.totals).toEqual([]);
    expect(model.identity.legal).toHaveLength(2);
    expect(officialDocument(doc)).toBe(true);
    expect(officialDocument({ ...doc, status: "CANCELLED" })).toBe(false);
  });

  it("renders actual A4 PDFs with the ODEM asset and paginates long commercial tables", async () => {
    const settings = parseDocumentSettings(undefined);
    for (const language of ["en", "fr"] as const) {
      const document = await PDFDocument.load(await renderCorporatePdf(specimen("invoice", language, settings, 95), settings, language));
      expect(document.getPageCount()).toBeGreaterThan(2);
      for (const page of document.getPages()) {
        expect(page.getWidth()).toBeCloseTo(595.28, 1);
        expect(page.getHeight()).toBeCloseTo(841.89, 1);
      }
    }
  });
});
