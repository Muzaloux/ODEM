import { z } from "zod";
import { apiError, requireApiPermission } from "@/lib/api-security";
import { freezeDocumentIdentity, pdfResponse } from "@/features/documents/archive";
import { object } from "@/features/documents/commercial";
import { parseDocumentSettings } from "@/features/documents/config";
import { renderCorporatePdf } from "@/features/documents/render";
import { prisma } from "@/lib/prisma";

const input = z.object({
  language: z.enum(["en", "fr"]),
  recipient: z.string().trim().min(1).max(500),
  subject: z.string().trim().min(1).max(250),
  body: z.string().trim().min(1).max(16000),
});

export async function POST(request: Request) {
  try {
    const actor = await requireApiPermission("company.manage");
    const parsed = input.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Enter the recipient, subject and letter body." }, { status: 400 });
    const { language, recipient, subject, body } = parsed.data;
    const snapshot = await freezeDocumentIdentity(prisma, {}, { requireIdentity: true });
    const company = object(snapshot.company);
    const settings = parseDocumentSettings(snapshot.documentTemplate);
    const fr = language === "fr";
    const date = new Intl.DateTimeFormat(fr ? "fr-FR" : "en-GB", { timeZone: "Africa/Douala", dateStyle: "long" }).format(new Date());
    const fields = (...keys: string[]) => keys.map(key => typeof company[key] === "string" ? company[key] as string : "").filter(Boolean);
    const legal = ["niu", "rccm"].map(key => key.toUpperCase() + " " + fields(key)[0]);
    const bytes = await renderCorporatePdf({
      title: fr ? "CORRESPONDANCE" : "CORRESPONDENCE", reference: "",
      identity: { name: fields("registeredName")[0], details: fields("businessDescription", "address", "telephone", "email", "websiteUrl"), legal, footer: fields("address", "email") },
      metadata: [date], parties: [{ title: fr ? "Destinataire" : "Recipient", text: recipient }],
      sections: [{ title: subject, text: body }],
      signature: settings.includeSignature ? settings.signatory || (fr ? "Signature autorisée" : "Authorized signature") : undefined,
    }, settings, language);
    await prisma.auditLog.create({ data: { userId: actor, action: "document.letter_exported", entity: "CompanyProfile", metadata: { language } } });
    return pdfResponse(bytes, "letter", true);
  } catch (error) { return apiError(error); }
}
