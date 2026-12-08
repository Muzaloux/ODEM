import { createHash } from "node:crypto";
import { Prisma, type CommercialDocument } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { InventoryError } from "@/features/inventory/errors";
import { commercialModel, officialDocument, object } from "./commercial";
import { documentSettingsKey, layoutVersion, parseDocumentSettings, type DocumentLanguage } from "./config";
import { renderCorporatePdf } from "./render";

export async function freezeDocumentIdentity(
  tx: Prisma.TransactionClient,
  snapshot: unknown,
  options: { requireIdentity?: boolean; additions?: Prisma.InputJsonObject } = {},
): Promise<Prisma.InputJsonObject> {
  const [company, configured] = await Promise.all([
    tx.companyProfile.findFirst({ orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: {
      registeredName: true, address: true, telephone: true, email: true, websiteUrl: true, niu: true,
      rccm: true, businessDescription: true, tradingName: true, legalStructure: true, generalManager: true,
    } }),
    tx.systemSetting.findUnique({ where: { key: documentSettingsKey }, select: { value: true } }),
  ]);
  if (options.requireIdentity && (!company || [company.registeredName, company.address, company.niu, company.rccm].some(value => !value?.trim()))) {
    throw new InventoryError("COMPANY_IDENTITY_REQUIRED", "Complete the registered company name, address, NIU and RCCM in Company Profile before issuing this document.", 409);
  }
  return {
    ...(object(snapshot) as Prisma.InputJsonObject),
    ...options.additions,
    company: company ?? ((object(snapshot).company as Prisma.InputJsonObject | undefined) ?? null),
    documentTemplate: parseDocumentSettings(configured?.value),
    documentLayout: layoutVersion,
  };
}

export async function archiveDocument(doc: CommercialDocument, language: DocumentLanguage, actor: string) {
  const key = { documentId: doc.id, language };
  const existing = await prisma.documentArtifact.findUnique({ where: { documentId_language: key } });
  if (existing) return existing;
  const { model, settings } = commercialModel(doc, language);
  const pdf = Buffer.from(await renderCorporatePdf(model, settings, language));
  const sha256 = createHash("sha256").update(pdf).digest("hex");
  return prisma.$transaction(async tx => {
    const inserted = await tx.documentArtifact.createMany({ data: [{
      ...key, templateVersion: layoutVersion + "." + settings.revision, sha256, pdf,
    }], skipDuplicates: true });
    if (inserted.count) await tx.auditLog.create({ data: {
      userId: actor, action: "document.pdf_archived", entity: "CommercialDocument", entityId: doc.id,
      metadata: { language, sha256, templateVersion: layoutVersion + "." + settings.revision },
    } });
    return tx.documentArtifact.findUniqueOrThrow({ where: { documentId_language: key } });
  });
}

export async function archiveAtIssue(doc: CommercialDocument, actor: string) {
  if (!officialDocument(doc)) return "unavailable";
  try {
    const settings = parseDocumentSettings(object(doc.snapshot).documentTemplate);
    await Promise.all([archiveDocument(doc, settings.language, actor), archiveDocument(doc, settings.language === "fr" ? "en" : "fr", actor)]);
    return "ready";
  } catch (error) {
    console.error("Could not archive document PDF", doc.id, error instanceof Error ? error.name : "UnknownError");
    return "pending";
  }
}

export function pdfResponse(bytes: Uint8Array, reference: string, download = false) {
  const filename = "ODEM-" + reference.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 100) + ".pdf";
  return new Response(Buffer.from(bytes), { headers: {
    "Content-Type": "application/pdf",
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
