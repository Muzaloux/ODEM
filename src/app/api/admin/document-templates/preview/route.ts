import { z } from "zod";
import { apiError, requireApiPermission } from "@/lib/api-security";
import { freezeDocumentIdentity, pdfResponse } from "@/features/documents/archive";
import { corporateIdentity } from "@/features/documents/commercial";
import { parseDocumentSettings, savedDocumentSettings } from "@/features/documents/config";
import { renderCorporatePdf } from "@/features/documents/render";
import { specimen } from "@/features/documents/specimen";
import { prisma } from "@/lib/prisma";

const input = z.object({ settings: savedDocumentSettings, type: z.string().max(30) });
export async function POST(request: Request) {
  try {
    await requireApiPermission("company.manage");
    const parsed = input.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Check the preview fields." }, { status: 400 });
    const settings = parseDocumentSettings(parsed.data.settings);
    const snapshot = await freezeDocumentIdentity(prisma, {});
    const identity = corporateIdentity(snapshot.company, settings.language, settings.footer);
    const document = specimen(parsed.data.type, settings.language, settings, 3, identity);
    return pdfResponse(await renderCorporatePdf(document, settings, settings.language), "template-preview");
  } catch (error) { return apiError(error); }
}
