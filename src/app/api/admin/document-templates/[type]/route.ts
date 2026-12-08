import { requireApiPermission, apiError } from "@/lib/api-security";
import { pdfResponse } from "@/features/documents/archive";
import { parseDocumentSettings, documentSettingsKey } from "@/features/documents/config";
import { renderCorporatePdf } from "@/features/documents/render";
import { specimen } from "@/features/documents/specimen";
import { documentTemplateOptions } from "@/features/documents/templates";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request, { params }: { params: Promise<{ type: string }> }) {
  try {
    const { type } = await params;
    const option = documentTemplateOptions.find((item) => item.key === type);
    if (!option) return new Response(null, { status: 404 });
    await requireApiPermission(option.permission);
    const saved = await prisma.systemSetting.findUnique({ where: { key: documentSettingsKey }, select: { value: true } });
    const defaults = parseDocumentSettings(saved?.value);
    const requested = new URL(request.url).searchParams.get("lang");
    const language = requested === "en" || requested === "fr" ? requested : defaults.language;
    const settings = { ...defaults, language };
    const bytes = await renderCorporatePdf(specimen(option.sampleType, language, settings), settings, language);
    return pdfResponse(bytes, "template-" + option.key, true);
  } catch (error) {
    return apiError(error);
  }
}
