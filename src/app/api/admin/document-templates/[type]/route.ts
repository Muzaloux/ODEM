import { requireApiPermission, apiError } from "@/lib/api-security";
import { pdfResponse } from "@/features/documents/archive";
import { corporateIdentity } from "@/features/documents/commercial";
import { parseDocumentSettings } from "@/features/documents/config";
import { renderCorporatePdf } from "@/features/documents/render";
import { specimen } from "@/features/documents/specimen";
import { documentTemplateOptions } from "@/features/documents/templates";
import { freezeDocumentIdentity } from "@/features/documents/archive";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request, { params }: { params: Promise<{ type: string }> }) {
  try {
    const { type } = await params;
    const option = documentTemplateOptions.find((item) => item.key === type);
    if (!option) return new Response(null, { status: 404 });
    await requireApiPermission(option.permission);
    const snapshot = await freezeDocumentIdentity(prisma, {});
    const defaults = parseDocumentSettings(snapshot.documentTemplate);
    const requested = new URL(request.url).searchParams.get("lang");
    const language = requested === "en" || requested === "fr" ? requested : defaults.language;
    const settings = { ...defaults, language };
    const identity = corporateIdentity(snapshot.company, language, settings.footer);
    const bytes = await renderCorporatePdf(specimen(option.sampleType, language, settings, 3, identity), settings, language);
    return pdfResponse(bytes, "template-" + option.key, true);
  } catch (error) {
    return apiError(error);
  }
}
